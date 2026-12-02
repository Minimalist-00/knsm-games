import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { lineSettings, type LineSettings } from "@/db/schema";
import { LINE_QUICK_REPLY } from "@/lib/line-logic";

export * from "@/lib/line-logic";

const LINE_API_BASE = "https://api.line.me/v2/bot/message";

/**
 * LINE Messaging API で Reply 送信する（Quick Reply 付き）
 */
export async function replyLineMessage(
  replyToken: string,
  text: string
): Promise<void> {
  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error("LINE_CHANNEL_ACCESS_TOKEN is not set");
  }

  const res = await fetch(`${LINE_API_BASE}/reply`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      replyToken,
      messages: [
        {
          type: "text",
          text,
          quickReply: LINE_QUICK_REPLY,
        },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LINE reply API failed (${res.status}): ${body}`);
  }
}

/**
 * LINE Messaging API で Push 送信する
 */
export async function pushLineMessage(to: string, text: string): Promise<void> {
  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error("LINE_CHANNEL_ACCESS_TOKEN is not set");
  }

  const res = await fetch(`${LINE_API_BASE}/push`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      to,
      messages: [
        {
          type: "text",
          text,
        },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LINE push API failed (${res.status}): ${body}`);
  }
}

/**
 * line_settings (id = 1) を取得（存在しなければ初期作成）
 */
export async function getOrCreateLineSettings(): Promise<LineSettings> {
  const db = getDb();
  const existing = await db
    .select()
    .from(lineSettings)
    .where(eq(lineSettings.id, 1))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  await db
    .insert(lineSettings)
    .values({ id: 1 })
    .onConflictDoNothing({ target: lineSettings.id });

  const created = await db
    .select()
    .from(lineSettings)
    .where(eq(lineSettings.id, 1))
    .limit(1);

  return created[0];
}
