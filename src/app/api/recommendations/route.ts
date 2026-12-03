import { NextResponse } from "next/server";
import { getCachedRecommendations } from "@/lib/recommendations";

export async function GET() {
  try {
    const recommendations = await getCachedRecommendations();
    return NextResponse.json({ recommendations });
  } catch (error) {
    console.error("[GET /api/recommendations]", error);
    return NextResponse.json(
      { error: "おすすめの取得に失敗しました" },
      { status: 500 }
    );
  }
}
