import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { games, gamePublicColumns, type GameStatus } from "@/db/schema";
import { ALL_MEMBER_IDS } from "@/lib/members";

interface PatchGameBody {
  memo?: string;
  memberMemo?: {
    memberId: string;
    text: string;
  };
  playerCount?: string;
  maxPlayers?: number | null;
  memberIds?: string[];
  isFavorite?: boolean;
  status?: GameStatus;
}

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = parseId(rawId);

  if (!id) {
    return NextResponse.json({ error: "不正なIDです" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as PatchGameBody;
    const db = getDb();

    const updates: Partial<typeof games.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (
      body.memberMemo &&
      typeof body.memberMemo.memberId === "string" &&
      ALL_MEMBER_IDS.includes(body.memberMemo.memberId) &&
      typeof body.memberMemo.text === "string"
    ) {
      const [current] = await db
        .select({
          memo: games.memo,
          memberMemos: games.memberMemos,
        })
        .from(games)
        .where(eq(games.id, id))
        .limit(1);

      const nextMemberMemos: Record<string, string> = {
        ...(current?.memberMemos ?? {}),
      };
      const trimmedText = body.memberMemo.text.trim();
      if (trimmedText) {
        nextMemberMemos[body.memberMemo.memberId] = trimmedText;
      } else {
        delete nextMemberMemos[body.memberMemo.memberId];
      }

      const combinedMemo = ALL_MEMBER_IDS.map((mid) => nextMemberMemos[mid])
        .filter((t): t is string => Boolean(t && t.trim()))
        .join(" / ");

      updates.memberMemos = nextMemberMemos;
      updates.memo = combinedMemo;
      if (current && current.memo !== combinedMemo) {
        updates.sentimentScore = null;
      }
    } else if (typeof body.memo === "string") {
      const nextMemo = body.memo.trim();
      const [current] = await db
        .select({ memo: games.memo })
        .from(games)
        .where(eq(games.id, id))
        .limit(1);
      updates.memo = nextMemo;
      if (current && current.memo !== nextMemo) {
        updates.sentimentScore = null;
      }
    }
    if (typeof body.playerCount === "string") {
      updates.playerCount = body.playerCount.trim();
    }
    if (body.maxPlayers === null) {
      updates.maxPlayers = null;
    } else if (
      typeof body.maxPlayers === "number" &&
      Number.isInteger(body.maxPlayers) &&
      body.maxPlayers >= 1 &&
      body.maxPlayers <= 64
    ) {
      updates.maxPlayers = body.maxPlayers;
    }
    if (Array.isArray(body.memberIds)) {
      updates.memberIds = body.memberIds.filter((m) =>
        ALL_MEMBER_IDS.includes(m)
      );
    }
    if (typeof body.isFavorite === "boolean") {
      updates.isFavorite = body.isFavorite;
    }
    if (body.status === "wishlist" || body.status === "played") {
      updates.status = body.status;
    }

    const [updated] = await db
      .update(games)
      .set(updates)
      .where(eq(games.id, id))
      .returning(gamePublicColumns);

    if (!updated) {
      return NextResponse.json(
        { error: "ゲームが見つかりませんでした" },
        { status: 404 }
      );
    }

    return NextResponse.json({ game: updated });
  } catch (error) {
    console.error("[PATCH /api/games/[id]]", error);
    return NextResponse.json(
      { error: "ゲームの更新に失敗しました" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = parseId(rawId);

  if (!id) {
    return NextResponse.json({ error: "不正なIDです" }, { status: 400 });
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(games)
      .where(eq(games.id, id))
      .returning(gamePublicColumns);

    if (!deleted) {
      return NextResponse.json(
        { error: "ゲームが見つかりませんでした" },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted });
  } catch (error) {
    console.error("[DELETE /api/games/[id]]", error);
    return NextResponse.json(
      { error: "ゲームの削除に失敗しました" },
      { status: 500 }
    );
  }
}
