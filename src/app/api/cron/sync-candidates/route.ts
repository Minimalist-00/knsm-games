import { NextRequest, NextResponse } from "next/server";
import { syncCandidatePool } from "@/lib/candidates-sync";
import { refreshRecommendations } from "@/lib/recommendations";

export const maxDuration = 60;

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const authHeader = request.headers.get("authorization");
  if (authHeader === `Bearer ${secret}`) return true;

  const cronHeader = request.headers.get("x-cron-secret");
  if (cronHeader === secret) return true;

  return false;
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const syncResult = await syncCandidatePool({
      mode: "cron",
      maxNewEmbeds: 125,
    });
    const recommendations = await refreshRecommendations();

    return NextResponse.json({
      ok: true,
      sync: syncResult,
      cachedRecommendations: recommendations.length,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[POST /api/cron/sync-candidates]", error);
    return NextResponse.json(
      { error: "候補ゲームの週次同期に失敗しました" },
      { status: 500 }
    );
  }
}
