import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { dismissedRecommendations, recommendationCache } from "@/db/schema";
import {
  getPaginatedRecommendations,
  refreshRecommendations,
  type DiscoverFilterParam,
} from "@/lib/recommendations";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { steamAppId?: number };
    const appId = body.steamAppId;

    if (typeof appId !== "number" || !Number.isInteger(appId) || appId <= 0) {
      return NextResponse.json(
        { error: "有効な steamAppId を指定してください" },
        { status: 400 }
      );
    }

    const db = getDb();
    await db
      .insert(dismissedRecommendations)
      .values({ steamAppId: appId })
      .onConflictDoNothing();

    await db
      .delete(recommendationCache)
      .where(eq(recommendationCache.steamAppId, appId));

    return NextResponse.json({ ok: true, steamAppId: appId });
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
    const filterRaw = request.nextUrl.searchParams.get("filter");
    const filter: DiscoverFilterParam =
      filterRaw === "recent" || filterRaw === "discount" ? filterRaw : "all";

    const db = getDb();
    await db.delete(dismissedRecommendations);
    await refreshRecommendations();
    const page = await getPaginatedRecommendations({
      offset: 0,
      limit: 24,
      filter,
    });
    return NextResponse.json({ ok: true, ...page });
  } catch (error) {
    console.error("[DELETE /api/recommendations/dismiss]", error);
    return NextResponse.json(
      { error: "非表示リストのリセットに失敗しました" },
      { status: 500 }
    );
  }
}
