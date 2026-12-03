import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { recommendationCache } from "@/db/schema";
import type {
  SteamPreviewData,
  SteamPreviewMovie,
  SteamPreviewReview,
  SteamPreviewScreenshot,
} from "@/types/game";

const STEAM_HEADERS = {
  "Accept-Language": "ja,en;q=0.5",
  "User-Agent": "KNSM-NextPlay/1.0",
};

const TWENTY_FOUR_HOURS_SEC = 86400;

interface RawAppDetailsMovie {
  id?: number;
  name?: string;
  thumbnail?: string;
  webm?: { "480"?: string; max?: string };
  mp4?: { "480"?: string; max?: string };
  hls_h264?: string;
  highlight?: boolean;
}

interface RawAppDetailsScreenshot {
  id?: number;
  path_thumbnail?: string;
  path_full?: string;
}

interface RawAppDetailsResponse {
  [appId: string]: {
    success?: boolean;
    data?: {
      steam_appid?: number;
      name?: string;
      short_description?: string;
      about_the_game?: string;
      detailed_description?: string;
      header_image?: string;
      developers?: string[];
      genres?: Array<{ description?: string }>;
      categories?: Array<{ description?: string }>;
      release_date?: { date?: string };
      movies?: RawAppDetailsMovie[];
      screenshots?: RawAppDetailsScreenshot[];
    };
  };
}

interface RawUserReviewsResponse {
  response?: {
    query_summary?: {
      review_score_desc?: string;
      total_positive?: number;
      total_reviews?: number;
    };
    reviews?: Array<{
      recommendationid?: string;
      voted_up?: boolean;
      votes_up?: number;
      timestamp_created?: number;
      review?: string;
      author?: {
        playtime_forever?: number;
      };
    }>;
  };
}

function htmlToReadableText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanSteamReviewBbCode(text: string): string {
  return text
    .replace(/\[\/?(?:h[1-6]|b|i|u|strike|spoiler|quote|code|list|olist|\*)\]/gi, "")
    .replace(/\[url=([^\]]+)\](.*?)\[\/url\]/gi, "$2")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function resolveMatchScore(appId: number): Promise<number | null> {
  try {
    const db = getDb();
    const cached = await db
      .select({ matchScore: recommendationCache.matchScore })
      .from(recommendationCache)
      .where(eq(recommendationCache.steamAppId, appId))
      .limit(1);

    if (cached.length > 0) {
      return cached[0].matchScore;
    }

    const simResult = await db.execute(sql`
      WITH target AS (
        SELECT COALESCE(
          (SELECT embedding FROM candidate_games WHERE steam_app_id = ${appId} AND embedding IS NOT NULL LIMIT 1),
          (SELECT embedding FROM games WHERE steam_app_id = ${appId} AND embedding IS NOT NULL LIMIT 1)
        ) AS vec
      ),
      sims AS (
        SELECT (1 - (g.embedding <=> target.vec)) AS sim
        FROM games g, target
        WHERE target.vec IS NOT NULL
          AND g.embedding IS NOT NULL
          AND g.steam_app_id != ${appId}
          AND (g.sentiment_score IS NULL OR g.sentiment_score >= -0.2)
        ORDER BY g.embedding <=> target.vec
        LIMIT 5
      )
      SELECT AVG(sim)::float AS avg_sim FROM sims
    `);

    const avgSim = Number(
      (simResult.rows[0] as { avg_sim?: number | null } | undefined)?.avg_sim
    );
    if (!Number.isFinite(avgSim) || avgSim <= 0) {
      return null;
    }

    return Math.max(
      60,
      Math.min(98, Math.round(60 + ((avgSim - 0.55) / 0.3) * 38))
    );
  } catch (err) {
    console.warn("[resolveMatchScore] skipped:", err);
    return null;
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ appId: string }> }
) {
  const { appId: rawAppId } = await context.params;
  if (!/^\d+$/.test(rawAppId)) {
    return NextResponse.json({ error: "不正なAppIDです" }, { status: 400 });
  }
  const appId = Number.parseInt(rawAppId, 10);
  if (!Number.isSafeInteger(appId) || appId <= 0) {
    return NextResponse.json({ error: "不正なAppIDです" }, { status: 400 });
  }

  try {
    const detailsUrl = `https://store.steampowered.com/api/appdetails?appids=${appId}&cc=jp&l=japanese`;
    const reviewsInput = JSON.stringify({
      appid: appId,
      languages: ["japanese"],
      num_per_page: 5,
    });
    const reviewsUrl = `https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/?input_json=${encodeURIComponent(
      reviewsInput
    )}`;

    const [detailsRes, reviewsRes, matchScore] = await Promise.all([
      fetch(detailsUrl, {
        headers: STEAM_HEADERS,
        next: { revalidate: TWENTY_FOUR_HOURS_SEC },
      }),
      fetch(reviewsUrl, {
        headers: STEAM_HEADERS,
        next: { revalidate: TWENTY_FOUR_HOURS_SEC },
      }).catch(() => null),
      resolveMatchScore(appId),
    ]);

    if (!detailsRes.ok) {
      return NextResponse.json(
        { error: "Steamから詳細を取得できませんでした" },
        { status: 502 }
      );
    }

    const detailsJson = (await detailsRes.json()) as RawAppDetailsResponse;
    const entry = detailsJson[String(appId)];
    if (!entry?.success || !entry.data) {
      return NextResponse.json(
        { error: "ゲーム情報が見つかりませんでした" },
        { status: 404 }
      );
    }

    const d = entry.data;
    const resolvedId = d.steam_appid ?? appId;

    const movies: SteamPreviewMovie[] = (d.movies ?? [])
      .map((m) => ({
        id: m.id ?? 0,
        name: m.name?.trim() || "トレーラー",
        thumbnail: m.thumbnail ?? "",
        mp4Url: m.mp4?.max || m.mp4?.["480"] || null,
        webmUrl: m.webm?.max || m.webm?.["480"] || null,
        hlsUrl: m.hls_h264 || null,
      }))
      .filter((m) => Boolean(m.mp4Url || m.webmUrl || m.hlsUrl));

    const screenshots: SteamPreviewScreenshot[] = (d.screenshots ?? [])
      .map((s, idx) => ({
        id: s.id ?? idx,
        thumbnail: s.path_thumbnail ?? s.path_full ?? "",
        full: s.path_full ?? s.path_thumbnail ?? "",
      }))
      .filter((s) => Boolean(s.full));

    let reviews: SteamPreviewReview[] = [];
    let reviewSummary: SteamPreviewData["reviewSummary"] = null;

    if (reviewsRes && reviewsRes.ok) {
      try {
        const reviewsJson = (await reviewsRes.json()) as RawUserReviewsResponse;
        const summary = reviewsJson.response?.query_summary;
        if (summary && typeof summary.total_reviews === "number") {
          reviewSummary = {
            reviewScoreDesc: summary.review_score_desc ?? "",
            totalPositive: summary.total_positive ?? 0,
            totalReviews: summary.total_reviews ?? 0,
          };
        }
        reviews = (reviewsJson.response?.reviews ?? [])
          .filter((r) => Boolean(r.review && r.review.trim()))
          .slice(0, 5)
          .map((r, idx) => ({
            recommendationId: r.recommendationid ?? `${appId}-${idx}`,
            votedUp: Boolean(r.voted_up),
            playtimeHours:
              typeof r.author?.playtime_forever === "number"
                ? Math.round((r.author.playtime_forever / 60) * 10) / 10
                : 0,
            votesUp: r.votes_up ?? 0,
            createdAt: r.timestamp_created ?? 0,
            review: cleanSteamReviewBbCode(r.review ?? ""),
          }));
      } catch (err) {
        console.warn("[GET /api/steam/preview] reviews parse failed:", err);
      }
    }

    const aboutRaw = d.about_the_game || d.detailed_description || d.short_description || "";
    const preview: SteamPreviewData = {
      appId: resolvedId,
      title: d.name?.trim() || `Steam App ${resolvedId}`,
      shortDescription: htmlToReadableText(d.short_description ?? ""),
      aboutTheGame: htmlToReadableText(aboutRaw).slice(0, 2200),
      headerImage:
        d.header_image ||
        `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${resolvedId}/header.jpg`,
      storeUrl: `https://store.steampowered.com/app/${resolvedId}/`,
      releaseDateText: d.release_date?.date?.trim() ?? "",
      developers: d.developers ?? [],
      genres: (d.genres ?? [])
        .map((g) => g.description?.trim())
        .filter((v): v is string => Boolean(v)),
      categories: (d.categories ?? [])
        .map((c) => c.description?.trim())
        .filter((v): v is string => Boolean(v)),
      movies,
      screenshots,
      reviews,
      reviewSummary,
      matchScore,
    };

    return NextResponse.json(
      { preview },
      {
        headers: {
          "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600",
        },
      }
    );
  } catch (error) {
    console.error("[GET /api/steam/preview/[appId]]", error);
    return NextResponse.json(
      { error: "詳細情報の取得に失敗しました" },
      { status: 500 }
    );
  }
}
