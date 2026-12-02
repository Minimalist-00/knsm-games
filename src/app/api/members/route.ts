import { NextResponse } from "next/server";
import { fetchAllMembers } from "@/lib/members";

export const revalidate = 86400;

export async function GET() {
  try {
    const members = await fetchAllMembers();
    return NextResponse.json(
      { members },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=86400, stale-while-revalidate=3600",
        },
      }
    );
  } catch (error) {
    console.error("[GET /api/members]", error);
    return NextResponse.json(
      { error: "メンバー情報の取得に失敗しました" },
      { status: 500 }
    );
  }
}
