import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { lineSettings } from "@/db/schema";
import {
  getNextTargetThursday,
  getOrCreateLineSettings,
  pushLineMessage,
  replyLineMessage,
  verifyLineSignature,
} from "@/lib/line";

interface LineWebhookSource {
  type?: "user" | "group" | "room";
  userId?: string;
  groupId?: string;
}

interface LineWebhookMessage {
  type?: string;
  text?: string;
}

interface LineWebhookEvent {
  type?: string;
  replyToken?: string;
  source?: LineWebhookSource;
  message?: LineWebhookMessage;
}

interface LineWebhookPayload {
  events?: LineWebhookEvent[];
}

function buildStatusReply(settings: {
  groupId: string | null;
  messageText: string;
  skippedDate: string | null;
}): string {
  const target = getNextTargetThursday();
  const isSkipped = settings.skippedDate === target.dateStr;
  const groupStatus = settings.groupId ? "連携済み ✅" : "未連携 ❌";
  const scheduleStatus = isSkipped ? "今週スキップ中 ⏸️" : "送信予定 ⏰";

  return [
    "📋 現在の設定状況",
    `・グループ連携: ${groupStatus}`,
    `・次回送信予定: ${target.displayDate}(木) 18:00（${scheduleStatus}）`,
    "",
    "【現在の告知文面】",
    settings.messageText,
    "",
    "💡 文面変更は「文面: 新しいメッセージ」と送ってね！",
  ].join("\n");
}

async function handleGroupEvent(event: LineWebhookEvent): Promise<void> {
  const groupId = event.source?.groupId;
  if (!groupId) return;

  if (event.type !== "join" && event.type !== "message") {
    return;
  }

  const db = getDb();
  const now = new Date();
  await db
    .insert(lineSettings)
    .values({
      id: 1,
      groupId,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: lineSettings.id,
      set: {
        groupId,
        updatedAt: now,
      },
    });
}

async function handleUserMessageEvent(event: LineWebhookEvent): Promise<void> {
  if (event.type !== "message" || event.message?.type !== "text") {
    return;
  }

  const userId = event.source?.userId;
  const replyToken = event.replyToken;
  const rawText = event.message.text ?? "";
  const text = rawText.trim();

  if (!userId || !replyToken) return;

  const db = getDb();
  let settings = await getOrCreateLineSettings();

  // 管理者自動ロック
  if (!settings.adminUserId) {
    const now = new Date();
    const updated = await db
      .update(lineSettings)
      .set({ adminUserId: userId, updatedAt: now })
      .where(eq(lineSettings.id, 1))
      .returning();
    if (updated[0]) {
      settings = updated[0];
    }
  } else if (settings.adminUserId !== userId) {
    // 管理者以外の1対1メッセージは無視
    return;
  }

  // コマンド処理
  if (text === "今週スキップ") {
    const target = getNextTargetThursday();
    await db
      .update(lineSettings)
      .set({ skippedDate: target.dateStr, updatedAt: new Date() })
      .where(eq(lineSettings.id, 1));

    await replyLineMessage(
      replyToken,
      `了解！今週（${target.displayDate} 木）の告知をスキップするよ。来週からは自動で再開します👍`
    );
    return;
  }

  if (text === "スキップ解除") {
    const target = getNextTargetThursday();
    await db
      .update(lineSettings)
      .set({ skippedDate: null, updatedAt: new Date() })
      .where(eq(lineSettings.id, 1));

    await replyLineMessage(
      replyToken,
      `スキップを解除したよ！今週（${target.displayDate} 木 18:00）に通常通り告知します📅`
    );
    return;
  }

  if (text === "今すぐ告知") {
    if (!settings.groupId) {
      await replyLineMessage(
        replyToken,
        "まだBotがグループに参加していないよ！対象グループにBotを招待して、グループ内で一言発言して連携させてね。"
      );
      return;
    }

    await pushLineMessage(settings.groupId, settings.messageText);
    await db
      .update(lineSettings)
      .set({ lastSentAt: new Date(), updatedAt: new Date() })
      .where(eq(lineSettings.id, 1));

    await replyLineMessage(replyToken, "グループに告知を送ったよ！✅");
    return;
  }

  if (/^文面[:：]/.test(text)) {
    const newMessage = text.replace(/^文面[:：]\s*/, "").trim();
    if (!newMessage) {
      await replyLineMessage(
        replyToken,
        "新しい文面が空だよ！「文面: 今週も21:30からやるよ！」のように送ってね。"
      );
      return;
    }

    await db
      .update(lineSettings)
      .set({ messageText: newMessage, updatedAt: new Date() })
      .where(eq(lineSettings.id, 1));

    await replyLineMessage(
      replyToken,
      `告知文面を更新したよ！\n\n【新しい文面】\n${newMessage}`
    );
    return;
  }

  // 「状態確認」および上記以外のテキスト
  await replyLineMessage(replyToken, buildStatusReply(settings));
}

export async function POST(request: NextRequest) {
  const channelSecret = process.env.LINE_CHANNEL_SECRET;
  if (!channelSecret) {
    console.error("[POST /api/line/webhook] LINE_CHANNEL_SECRET is not set");
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-line-signature");

  if (!verifyLineSignature(rawBody, signature, channelSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: LineWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as LineWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const events = Array.isArray(payload.events) ? payload.events : [];

  try {
    for (const event of events) {
      if (event.source?.type === "group") {
        // グループ内ではサイレント処理（返信しない）
        await handleGroupEvent(event);
      } else if (event.source?.type === "user") {
        await handleUserMessageEvent(event);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/line/webhook]", error);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
