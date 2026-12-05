import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { recommendationCache } from "@/db/schema";
import { fetchSteamReviewSummary } from "@/lib/steam-extended";
import { sanitizeSteamAboutHtml } from "@/lib/sanitize-html";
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

const ONE_HOUR_SEC = 3600;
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

interface RawSteamReviewEntry {
  recommendationid?: string;
  voted_up?: boolean;
  votes_up?: number;
  votes_funny?: number;
  weighted_vote_score?: number | string;
  timestamp_created?: number;
  review?: string;
  author?: {
    playtime_forever?: number;
  };
}

interface RawUserReviewsResponse {
  response?: {
    reviews?: RawSteamReviewEntry[];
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

/**
 * 日本語レビュー（review_type: 1 = 好評 / 2 = 不評）を全期間（day_range: 0）で取得し、
 * 参考になった数・面白い数・weighted_vote_score を考慮した降順で上位 limit 件を抽出する。
 */
async function fetchJapaneseReviewsByType(
  appId: number,
  reviewType: "positive" | "negative",
  fetchCount: number,
  limit: number
): Promise<SteamPreviewReview[]> {
  const input = {
    appid: appId,
    languages: ["japanese"],
    review_type: reviewType === "positive" ? 1 : 2, // 1 = positive, 2 = negative
    purchase_type: 1, // 1 = all purchase types
    day_range: 0, // 0 = all-time helpful reviews
    num_per_page: fetchCount,
  };

  const url = `https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/?input_json=${encodeURIComponent(
    JSON.stringify(input)
  )}`;

  try {
    const res = await fetch(url, {
      headers: STEAM_HEADERS,
      next: { revalidate: ONE_HOUR_SEC },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) return [];

    const json = (await res.json()) as RawUserReviewsResponse;
    const rawList = json.response?.reviews ?? [];
    const expectedVotedUp = reviewType === "positive";

    const seen = new Set<string>();
    const normalized: SteamPreviewReview[] = [];

    for (let idx = 0; idx < rawList.length; idx++) {
      const r = rawList[idx];
      if (!r || Boolean(r.voted_up) !== expectedVotedUp) continue;

      const cleaned = cleanSteamReviewBbCode(r.review ?? "");
      if (!cleaned) continue;

      const recId = r.recommendationid ?? `${appId}-${reviewType}-${idx}`;
      if (seen.has(recId)) continue;
      seen.add(recId);

      const playtimeMinutes =
        typeof r.author?.playtime_forever === "number" &&
        Number.isFinite(r.author.playtime_forever)
          ? Math.max(0, Math.round(r.author.playtime_forever))
          : 0;
      const votesUp =
        typeof r.votes_up === "number" && Number.isFinite(r.votes_up)
          ? Math.max(0, Math.round(r.votes_up))
          : 0;
      const votesFunny =
        typeof r.votes_funny === "number" && Number.isFinite(r.votes_funny)
          ? Math.max(0, Math.round(r.votes_funny))
          : 0;
      const weightedVoteScore = Number.isFinite(Number(r.weighted_vote_score))
        ? Number(r.weighted_vote_score)
        : 0;

      normalized.push({
        recommendationId: recId,
        votedUp: expectedVotedUp,
        playtimeMinutes,
        playtimeHours: Math.round((playtimeMinutes / 60) * 10) / 10,
        votesUp,
        votesFunny,
        weightedVoteScore,
        createdAt: r.timestamp_created ?? 0,
        review: cleaned,
      });
    }

    // 参考になった数・面白い数・weighted_vote_score を総合して降順ソート
    normalized.sort((a, b) => {
      const scoreA = a.votesUp + a.votesFunny * 0.5 + a.weightedVoteScore * 2;
      const scoreB = b.votesUp + b.votesFunny * 0.5 + b.weightedVoteScore * 2;
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (b.votesUp !== a.votesUp) return b.votesUp - a.votesUp;
      if (b.votesFunny !== a.votesFunny) return b.votesFunny - a.votesFunny;
      if (b.weightedVoteScore !== a.weightedVoteScore) {
        return b.weightedVoteScore - a.weightedVoteScore;
      }
      return b.createdAt - a.createdAt;
    });

    return normalized.slice(0, limit);
  } catch (err) {
    console.warn(
      `[GET /api/steam/preview] Japanese ${reviewType} reviews fetch failed:`,
      err
    );
    return [];
  }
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

    const [
      detailsRes,
      globalReviewInfo,
      positiveReviews,
      negativeReviews,
      matchScore,
    ] = await Promise.all([
      fetch(detailsUrl, {
        headers: STEAM_HEADERS,
        next: { revalidate: TWENTY_FOUR_HOURS_SEC },
      }),
      fetchSteamReviewSummary(appId).catch((err) => {
        console.warn("[GET /api/steam/preview] global review summary failed:", err);
        return null;
      }),
      fetchJapaneseReviewsByType(appId, "positive", 15, 5),
      fetchJapaneseReviewsByType(appId, "negative", 10, 3),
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

    const reviewSummary: SteamPreviewData["reviewSummary"] =
      globalReviewInfo &&
      globalReviewInfo.reviewCount !== null &&
      globalReviewInfo.reviewCount > 0
        ? {
            reviewScoreDesc: globalReviewInfo.reviewScoreDesc ?? "",
            reviewSummaryJa: globalReviewInfo.reviewSummary,
            reviewPercent: globalReviewInfo.reviewPercent,
            totalPositive: globalReviewInfo.totalPositive ?? 0,
            totalReviews: globalReviewInfo.reviewCount,
          }
        : null;

    const aboutRaw =
      (d.about_the_game && d.about_the_game.trim()) ||
      (d.detailed_description && d.detailed_description.trim()) ||
      "";
    const aboutTheGameHtml = sanitizeSteamAboutHtml(aboutRaw);
    const shortDescription = htmlToReadableText(d.short_description ?? "");
    const aboutTheGame = htmlToReadableText(aboutRaw || d.short_description || "").slice(
      0,
      2200
    );

    const preview: SteamPreviewData = {
      appId: resolvedId,
      title: d.name?.trim() || `Steam App ${resolvedId}`,
      shortDescription,
      aboutTheGame,
      aboutTheGameHtml,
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
      reviews: [...positiveReviews, ...negativeReviews],
      positiveReviews,
      negativeReviews,
      reviewSummary,
      matchScore,
    };

    return NextResponse.json(
      { preview },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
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
