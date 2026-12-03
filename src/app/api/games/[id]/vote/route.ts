import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { games, gamePublicColumns } from "@/db/schema";
import { ALL_MEMBER_IDS } from "@/lib/members";

interface VoteBody {
  memberId?: string;
}

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = parseId(rawId);

  if (!id) {
    return NextResponse.json({ error: "不正なIDです" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as VoteBody;
    const memberId = typeof body.memberId === "string" ? body.memberId : "";

    if (!ALL_MEMBER_IDS.includes(memberId)) {
      return NextResponse.json(
        { error: "有効なメンバーIDを指定してください" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [current] = await db
      .select({
        id: games.id,
        votedMemberIds: games.votedMemberIds,
      })
      .from(games)
      .where(eq(games.id, id))
      .limit(1);

    if (!current) {
      return NextResponse.json(
        { error: "ゲームが見つかりませんでした" },
        { status: 404 }
      );
    }

    const currentSet = new Set(
      (current.votedMemberIds ?? []).filter((m) => ALL_MEMBER_IDS.includes(m))
    );
    const willVote = !currentSet.has(memberId);
    if (willVote) {
      currentSet.add(memberId);
    } else {
      currentSet.delete(memberId);
    }

    // KNSM順で正規化して保存
    const nextVotedMemberIds = ALL_MEMBER_IDS.filter((m) => currentSet.has(m));

    const [updated] = await db
      .update(games)
      .set({
        votedMemberIds: nextVotedMemberIds,
        isFavorite: nextVotedMemberIds.length > 0,
        updatedAt: new Date(),
      })
      .where(eq(games.id, id))
      .returning(gamePublicColumns);

    return NextResponse.json({ game: updated, voted: willVote });
  } catch (error) {
    console.error("[POST /api/games/[id]/vote]", error);
    return NextResponse.json(
      { error: "投票の更新に失敗しました" },
      { status: 500 }
    );
  }
}
