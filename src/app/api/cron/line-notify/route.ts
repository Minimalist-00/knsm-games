import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { lineSettings } from "@/db/schema";
import {
  evaluateWeeklyNotify,
  getOrCreateLineSettings,
  pushLineMessage,
} from "@/lib/line";

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const authHeader = request.headers.get("authorization");
  if (authHeader === `Bearer ${secret}`) return true;

  const cronHeader = request.headers.get("x-cron-secret");
  if (cronHeader === secret) return true;

  return false;
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const settings = await getOrCreateLineSettings();
    const decision = evaluateWeeklyNotify(settings);

    if (decision.action === "no_group") {
      return NextResponse.json({ status: "no_group" });
    }

    if (decision.action === "skipped") {
      return NextResponse.json({ status: "skipped", date: decision.date });
    }

    await pushLineMessage(decision.groupId, decision.messageText);

    const db = getDb();
    const now = new Date();
    await db
      .update(lineSettings)
      .set({ lastSentAt: now, updatedAt: now })
      .where(eq(lineSettings.id, 1));

    return NextResponse.json({ status: "sent", date: decision.date });
  } catch (error) {
    console.error("[POST /api/cron/line-notify]", error);
    return NextResponse.json(
      { error: "LINE定期告知の送信に失敗しました" },
      { status: 500 }
    );
  }
}
