import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { lineSettings, type LineSettings } from "@/db/schema";

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const LINE_API_BASE = "https://api.line.me/v2/bot/message";

export const LINE_QUICK_REPLY = {
  items: [
    {
      type: "action",
      action: { type: "message", label: "今週スキップ", text: "今週スキップ" },
    },
    {
      type: "action",
      action: { type: "message", label: "スキップ解除", text: "スキップ解除" },
    },
    {
      type: "action",
      action: { type: "message", label: "今すぐ告知", text: "今すぐ告知" },
    },
    {
      type: "action",
      action: { type: "message", label: "状態確認", text: "状態確認" },
    },
  ],
} as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * 指定時刻の JST における日付文字列（YYYY-MM-DD）を返す
 */
export function getJstDateString(now: Date = new Date()): string {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  const year = jst.getUTCFullYear();
  const month = pad2(jst.getUTCMonth() + 1);
  const day = pad2(jst.getUTCDate());
  return `${year}-${month}-${day}`;
}

export interface TargetThursday {
  /** JST基準 YYYY-MM-DD */
  dateStr: string;
  /** 表示用 MM/DD */
  displayDate: string;
}

/**
 * 直近の送信対象となる木曜日（JST基準）を算出する。
 * 現在が木曜 18:00 未満なら当日、木曜 18:00 以降なら翌週木曜を返す。
 */
export function getNextTargetThursday(now: Date = new Date()): TargetThursday {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  const dayOfWeek = jst.getUTCDay(); // 0:日, 1:月, 2:火, 3:水, 4:木, 5:金, 6:土
  const hours = jst.getUTCHours();

  let daysUntilThursday = (4 - dayOfWeek + 7) % 7;
  if (daysUntilThursday === 0 && hours >= 18) {
    daysUntilThursday = 7;
  }

  const target = new Date(
    Date.UTC(
      jst.getUTCFullYear(),
      jst.getUTCMonth(),
      jst.getUTCDate() + daysUntilThursday
    )
  );

  const year = target.getUTCFullYear();
  const month = pad2(target.getUTCMonth() + 1);
  const day = pad2(target.getUTCDate());

  return {
    dateStr: `${year}-${month}-${day}`,
    displayDate: `${month}/${day}`,
  };
}

/**
 * LINE Webhook の x-line-signature を検証する
 */
export function verifyLineSignature(
  rawBody: string,
  signature: string | null,
  channelSecret: string
): boolean {
  if (!signature || !channelSecret) return false;

  const expected = crypto
    .createHmac("sha256", channelSecret)
    .update(rawBody)
    .digest("base64");

  const expectedBuf = Buffer.from(expected, "utf8");
  const signatureBuf = Buffer.from(signature, "utf8");

  if (expectedBuf.length !== signatureBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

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

/**
 * Cron実行時の送信判定（単体テスト・API双方で使用）
 */
export type CronNotifyDecision =
  | { action: "no_group" }
  | { action: "skipped"; date: string }
  | { action: "send"; date: string; groupId: string; messageText: string };

export function evaluateWeeklyNotify(
  settings: Pick<LineSettings, "groupId" | "skippedDate" | "messageText">,
  now: Date = new Date()
): CronNotifyDecision {
  if (!settings.groupId) {
    return { action: "no_group" };
  }

  const todayJst = getJstDateString(now);
  if (settings.skippedDate === todayJst) {
    return { action: "skipped", date: todayJst };
  }

  return {
    action: "send",
    date: todayJst,
    groupId: settings.groupId,
    messageText: settings.messageText,
  };
}
