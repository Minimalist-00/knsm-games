import { NextRequest, NextResponse } from "next/server";
import {
  getPaginatedRecommendations,
  refreshRecommendations,
  type DiscoverFilterParam,
} from "@/lib/recommendations";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const filterRaw = request.nextUrl.searchParams.get("filter");
    const filter: DiscoverFilterParam =
      filterRaw === "recent" || filterRaw === "discount" ? filterRaw : "all";

    await refreshRecommendations();
    const page = await getPaginatedRecommendations({
      offset: 0,
      limit: 24,
      filter,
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
