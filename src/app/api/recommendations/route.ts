import { NextRequest, NextResponse } from "next/server";
import {
  getPaginatedRecommendations,
  type DiscoverFilterParam,
} from "@/lib/recommendations";
import { parseTagCategoriesParam } from "@/lib/tag-categories";

function parseFilter(raw: string | null): DiscoverFilterParam {
  if (raw === "recent" || raw === "discount") return raw;
  return "all";
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const offsetRaw = Number.parseInt(searchParams.get("offset") ?? "0", 10);
    const limitRaw = Number.parseInt(searchParams.get("limit") ?? "24", 10);
    const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : 0;
    const limit =
      Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(60, limitRaw) : 24;
    const filter = parseFilter(searchParams.get("filter"));
    const categories = parseTagCategoriesParam(searchParams.get("categories"));

    const result = await getPaginatedRecommendations({
      offset,
      limit,
      filter,
      categories,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[GET /api/recommendations]", error);
    return NextResponse.json(
      { error: "おすすめの取得に失敗しました" },
      { status: 500 }
    );
  }
}
