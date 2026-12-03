import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  candidateGames,
  dismissedRecommendations,
  recommendationCache,
  type DismissReason,
} from "@/db/schema";
import {
  getPaginatedRecommendations,
  refreshRecommendations,
  type DiscoverFilterParam,
} from "@/lib/recommendations";
import { parseTagCategoriesParam } from "@/lib/tag-categories";

export const maxDuration = 60;

export async function GET() {
  try {
    const db = getDb();
    const rows = await db
      .select({
        steamAppId: dismissedRecommendations.steamAppId,
        reason: dismissedRecommendations.reason,
        dismissedAt: dismissedRecommendations.createdAt,
        title: candidateGames.title,
        headerImage: candidateGames.headerImage,
        isFree: candidateGames.isFree,
        priceInitial: candidateGames.priceInitial,
        priceFinal: candidateGames.priceFinal,
        discountPercent: candidateGames.discountPercent,
        releaseDateText: candidateGames.releaseDateText,
      })
      .from(dismissedRecommendations)
      .leftJoin(
        candidateGames,
        eq(dismissedRecommendations.steamAppId, candidateGames.steamAppId)
      )
      .orderBy(desc(dismissedRecommendations.createdAt));

    const items = rows.map((row) => ({
      steamAppId: row.steamAppId,
      title: row.title ?? `Steam App #${row.steamAppId}`,
      headerImage:
        row.headerImage ??
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${row.steamAppId}/header.jpg`,
      storeUrl: `https://store.steampowered.com/app/${row.steamAppId}/`,
      reason: (row.reason ?? "not_interested") as DismissReason,
      isFree: row.isFree ?? false,
      priceInitial: row.priceInitial ?? null,
      priceFinal: row.priceFinal ?? null,
      discountPercent: row.discountPercent ?? 0,
      releaseDateText: row.releaseDateText ?? "",
      dismissedAt: row.dismissedAt.toISOString(),
    }));

    return NextResponse.json({ items, count: items.length });
  } catch (error) {
    console.error("[GET /api/recommendations/dismiss]", error);
    return NextResponse.json(
      { error: "非表示一覧の取得に失敗しました" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      steamAppId?: number;
      reason?: unknown;
    };
    const appId = body.steamAppId;

    if (typeof appId !== "number" || !Number.isInteger(appId) || appId <= 0) {
      return NextResponse.json(
        { error: "有効な steamAppId を指定してください" },
        { status: 400 }
      );
    }

    let reason: DismissReason = "not_interested";
    if (body.reason !== undefined) {
      if (body.reason === "played" || body.reason === "not_interested") {
        reason = body.reason;
      } else {
        return NextResponse.json(
          { error: "有効な reason を指定してください" },
          { status: 400 }
        );
      }
    }

    const db = getDb();
    const now = new Date();
    await db
      .insert(dismissedRecommendations)
      .values({ steamAppId: appId, reason, createdAt: now })
      .onConflictDoUpdate({
        target: dismissedRecommendations.steamAppId,
        set: { reason, createdAt: now },
      });

    await db
      .delete(recommendationCache)
      .where(eq(recommendationCache.steamAppId, appId));

    return NextResponse.json({ ok: true, steamAppId: appId, reason });
  } catch (error) {
    console.error("[POST /api/recommendations/dismiss]", error);
    return NextResponse.json(
      { error: "非表示登録に失敗しました" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const appIdRaw = request.nextUrl.searchParams.get("steamAppId");
    const skipRefresh = request.nextUrl.searchParams.get("skipRefresh") === "true";
    const filterRaw = request.nextUrl.searchParams.get("filter");
    const filter: DiscoverFilterParam =
      filterRaw === "recent" || filterRaw === "discount" ? filterRaw : "all";
    const categories = parseTagCategoriesParam(
      request.nextUrl.searchParams.get("categories")
    );

    const db = getDb();

    if (appIdRaw !== null) {
      if (!/^\d+$/.test(appIdRaw)) {
        return NextResponse.json(
          { error: "有効な steamAppId を指定してください" },
          { status: 400 }
        );
      }
      const appId = Number.parseInt(appIdRaw, 10);
      await db
        .delete(dismissedRecommendations)
        .where(eq(dismissedRecommendations.steamAppId, appId));

      if (skipRefresh) {
        return NextResponse.json({ ok: true, steamAppId: appId });
      }

      await refreshRecommendations();
      const page = await getPaginatedRecommendations({
        offset: 0,
        limit: 24,
        filter,
        categories,
      });
      return NextResponse.json({ ok: true, steamAppId: appId, ...page });
    }

    await db.delete(dismissedRecommendations);
    await refreshRecommendations();
    const page = await getPaginatedRecommendations({
      offset: 0,
      limit: 24,
      filter,
      categories,
    });
    return NextResponse.json({ ok: true, ...page });
  } catch (error) {
    console.error("[DELETE /api/recommendations/dismiss]", error);
    return NextResponse.json(
      { error: "非表示の解除に失敗しました" },
      { status: 500 }
    );
  }
}
