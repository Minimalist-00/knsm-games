import { NextResponse } from "next/server";
import { refreshRecommendations } from "@/lib/recommendations";

export const maxDuration = 60;

export async function POST() {
  try {
    const recommendations = await refreshRecommendations();
    return NextResponse.json({
      recommendations,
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
