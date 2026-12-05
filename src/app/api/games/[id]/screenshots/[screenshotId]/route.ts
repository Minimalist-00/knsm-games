import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { gameScreenshots } from "@/db/schema";

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; screenshotId: string }> }
) {
  const { id: rawId, screenshotId: rawScreenshotId } = await context.params;
  const id = parseId(rawId);
  const screenshotId = parseId(rawScreenshotId);

  if (!id || !screenshotId) {
    return NextResponse.json({ error: "不正なIDです" }, { status: 400 });
  }

  try {
    const db = getDb();
    const deleted = await db
      .delete(gameScreenshots)
      .where(
        and(
          eq(gameScreenshots.id, screenshotId),
          eq(gameScreenshots.gameId, id)
        )
      )
      .returning({ id: gameScreenshots.id });

    if (deleted.length === 0) {
      return NextResponse.json(
        { error: "スクリーンショットが見つかりませんでした" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      deletedId: screenshotId,
    });
  } catch (error) {
    console.error(
      "[DELETE /api/games/[id]/screenshots/[screenshotId]]",
      error
    );
    return NextResponse.json(
      { error: "スクリーンショットの削除に失敗しました" },
      { status: 500 }
    );
  }
}
