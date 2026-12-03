import { NextRequest, NextResponse } from "next/server";
import {
  getPaginatedRecommendations,
  refreshRecommendations,
  type DiscoverFilterParam,
} from "@/lib/recommendations";
import { parseTagCategoriesParam } from "@/lib/tag-categories";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const filterRaw = request.nextUrl.searchParams.get("filter");
    const filter: DiscoverFilterParam =
      filterRaw === "recent" || filterRaw === "discount" ? filterRaw : "all";
    const categories = parseTagCategoriesParam(
      request.nextUrl.searchParams.get("categories")
    );

    await refreshRecommendations();
    const page = await getPaginatedRecommendations({
      offset: 0,
      limit: 24,
      filter,
      categories,
    });

    return NextResponse.json({
      ...page,
      refreshedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[POST /api/recommendations/refresh]", error);
    return NextResponse.json(
      { error: "おすすめの再計算に失敗しました" },
      { status: 500 }
    );
  }
}
