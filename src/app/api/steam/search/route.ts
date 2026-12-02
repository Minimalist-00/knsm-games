import { NextRequest, NextResponse } from "next/server";
import { searchSteamGames } from "@/lib/steam";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";

  if (!q) {
    return NextResponse.json({ items: [] });
  }

  try {
    const items = await searchSteamGames(q);
    return NextResponse.json({ items });
  } catch (error) {
    console.error("[GET /api/steam/search]", error);
    return NextResponse.json(
      { error: "Steam検索の取得に失敗しました" },
      { status: 502 }
    );
  }
}
