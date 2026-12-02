import crypto from "node:crypto";

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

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
 * Cron実行時の送信判定
 */
export type CronNotifyDecision =
  | { action: "no_group" }
  | { action: "skipped"; date: string }
  | { action: "send"; date: string; groupId: string; messageText: string };

export function evaluateWeeklyNotify(
  settings: {
    groupId: string | null;
    skippedDate: string | null;
    messageText: string;
  },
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
