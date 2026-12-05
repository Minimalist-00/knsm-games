import { NextRequest, NextResponse } from "next/server";
import { syncSteamWishlistsToVotes } from "@/lib/steam-wishlist";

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
    const summary = await syncSteamWishlistsToVotes();
    return NextResponse.json({
      ok: true,
      ...summary,
    });
  } catch (error) {
    console.error("[POST /api/cron/sync-wishlists]", error);
    return NextResponse.json(
      { error: "Steamウィッシュリスト同期処理に失敗しました" },
      { status: 500 }
    );
  }
}
