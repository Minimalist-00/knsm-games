import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { games, gameScreenshots } from "@/db/schema";
import { ALL_MEMBER_IDS } from "@/lib/members";
import type { GameScreenshotItem } from "@/types/game";

const MAX_SCREENSHOT_BYTES = 1_048_576; // 1MB
const MAX_CAPTION_LENGTH = 200;
const DATA_URI_REGEX = /^data:image\/(webp|jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/;

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function toScreenshotItem(
  row: typeof gameScreenshots.$inferSelect
): GameScreenshotItem {
  return {
    id: row.id,
    gameId: row.gameId,
    uploadedBy: row.uploadedBy,
    imageData: row.imageData,
    caption: row.caption,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(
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
    const [game] = await db
      .select({ id: games.id })
      .from(games)
      .where(eq(games.id, id))
      .limit(1);

    if (!game) {
      return NextResponse.json(
        { error: "ゲームが見つかりませんでした" },
        { status: 404 }
      );
    }

    const rows = await db
      .select()
      .from(gameScreenshots)
      .where(eq(gameScreenshots.gameId, id))
      .orderBy(desc(gameScreenshots.createdAt), desc(gameScreenshots.id));

    return NextResponse.json({
      screenshots: rows.map(toScreenshotItem),
    });
  } catch (error) {
    console.error("[GET /api/games/[id]/screenshots]", error);
    return NextResponse.json(
      { error: "スクリーンショット一覧の取得に失敗しました" },
      { status: 500 }
    );
  }
}

interface PostScreenshotBody {
  imageData?: unknown;
  image_data?: unknown;
  uploadedBy?: unknown;
  uploaded_by?: unknown;
  caption?: unknown;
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

  let body: PostScreenshotBody;
  try {
    body = (await request.json()) as PostScreenshotBody;
  } catch {
    return NextResponse.json(
      { error: "リクエストJSONが不正です" },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "リクエストボディが不正です" },
      { status: 400 }
    );
  }

  const rawImageData = body.imageData ?? body.image_data;
  if (typeof rawImageData !== "string") {
    return NextResponse.json(
      { error: "画像データの形式が不正です" },
      { status: 400 }
    );
  }

  const match = rawImageData.match(DATA_URI_REGEX);
  if (!match) {
    return NextResponse.json(
      { error: "画像データの形式が不正です" },
      { status: 400 }
    );
  }

  const base64Part = match[2];
  const decodedBytes = Buffer.from(base64Part, "base64").byteLength;
  if (decodedBytes <= 0) {
    return NextResponse.json(
      { error: "画像データが空です" },
      { status: 400 }
    );
  }
  if (decodedBytes > MAX_SCREENSHOT_BYTES) {
    return NextResponse.json(
      { error: "画像サイズは1MB以下にしてください" },
      { status: 413 }
    );
  }

  const rawUploadedBy =
    body.uploadedBy !== undefined ? body.uploadedBy : body.uploaded_by;
  let uploadedBy: string | null = null;
  if (rawUploadedBy !== undefined && rawUploadedBy !== null) {
    if (typeof rawUploadedBy !== "string") {
      return NextResponse.json(
        { error: "不正なメンバーIDです" },
        { status: 400 }
      );
    }
    const trimmedUploader = rawUploadedBy.trim();
    if (trimmedUploader.length > 0) {
      if (!ALL_MEMBER_IDS.includes(trimmedUploader)) {
        return NextResponse.json(
          { error: "不正なメンバーIDです" },
          { status: 400 }
        );
      }
      uploadedBy = trimmedUploader;
    }
  }

  let caption: string | null = null;
  if (body.caption !== undefined && body.caption !== null) {
    if (typeof body.caption !== "string") {
      return NextResponse.json(
        { error: "キャプションの形式が不正です" },
        { status: 400 }
      );
    }
    const trimmedCaption = body.caption.trim().slice(0, MAX_CAPTION_LENGTH);
    caption = trimmedCaption.length > 0 ? trimmedCaption : null;
  }

  try {
    const db = getDb();
    const [game] = await db
      .select({ id: games.id })
      .from(games)
      .where(eq(games.id, id))
      .limit(1);

    if (!game) {
      return NextResponse.json(
        { error: "ゲームが見つかりませんでした" },
        { status: 404 }
      );
    }

    const [inserted] = await db
      .insert(gameScreenshots)
      .values({
        gameId: id,
        uploadedBy,
        imageData: rawImageData,
        caption,
      })
      .returning();

    return NextResponse.json(
      { screenshot: toScreenshotItem(inserted) },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/games/[id]/screenshots]", error);
    return NextResponse.json(
      { error: "スクリーンショットの保存に失敗しました" },
      { status: 500 }
    );
  }
}
