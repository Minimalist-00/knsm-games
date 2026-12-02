import { NextRequest, NextResponse } from "next/server";
import { extractSteamAppId, fetchSteamAppDetails } from "@/lib/steam";

export async function GET(request: NextRequest) {
  const input = request.nextUrl.searchParams.get("input")?.trim() ?? "";
  const appId = extractSteamAppId(input);

  if (!appId) {
    return NextResponse.json(
      { error: "有効なSteam URLまたはAppIDを指定してください" },
      { status: 400 }
    );
  }

  try {
    const details = await fetchSteamAppDetails(appId);
    if (!details) {
      return NextResponse.json(
        { error: "指定されたSteamゲームが見つかりませんでした" },
        { status: 404 }
      );
    }

    return NextResponse.json({ game: details });
  } catch (error) {
    console.error("[GET /api/steam/details]", error);
    return NextResponse.json(
      { error: "Steam詳細情報の取得に失敗しました" },
      { status: 502 }
    );
  }
}
