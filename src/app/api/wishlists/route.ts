import { NextResponse } from "next/server";
import { fetchAllMemberWishlists } from "@/lib/members";

export const revalidate = 1800;

export async function GET() {
  try {
    const wishlists = await fetchAllMemberWishlists();
    return NextResponse.json(
      { wishlists },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=1800, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    console.error("[GET /api/wishlists]", error);
    return NextResponse.json({ wishlists: {} }, { status: 200 });
  }
}
