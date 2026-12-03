import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { games, type GameTier } from "@/db/schema";

const VALID_TIERS = new Set<GameTier>(["GOD", "S", "A", "B", "C"]);

interface TierOrderInputItem {
  id?: unknown;
  tier?: unknown;
  tier_order?: unknown;
  tierOrder?: unknown;
}

interface NormalizedTierOrderItem {
  id: number;
  tier: GameTier | null;
  tierOrder: number;
}

function isValidTier(value: unknown): value is GameTier | null {
  return value === null || (typeof value === "string" && VALID_TIERS.has(value as GameTier));
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export async function PATCH(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "リクエストJSONの解析に失敗しました" },
      { status: 400 }
    );
  }

  if (
    typeof rawBody !== "object" ||
    rawBody === null ||
    !Array.isArray((rawBody as { items?: unknown }).items)
  ) {
    return NextResponse.json(
      { error: "items 配列を指定してください" },
      { status: 400 }
    );
  }

  const rawItems = (rawBody as { items: unknown[] }).items;
  if (rawItems.length === 0) {
    return NextResponse.json({ ok: true, updatedCount: 0 });
  }

  const normalizedItems: NormalizedTierOrderItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (typeof item !== "object" || item === null) {
      return NextResponse.json(
        { error: `items[${i}] が不正なオブジェクトです` },
        { status: 400 }
      );
    }

    const candidate = item as TierOrderInputItem;
    if (!isPositiveSafeInteger(candidate.id)) {
      return NextResponse.json(
        { error: `items[${i}].id は正の整数である必要があります` },
        { status: 400 }
      );
    }

    if (!isValidTier(candidate.tier)) {
      return NextResponse.json(
        { error: `items[${i}].tier は "GOD" | "S" | "A" | "B" | "C" | null のいずれかである必要があります` },
        { status: 400 }
      );
    }

    const rawOrder = candidate.tier_order ?? candidate.tierOrder;
    if (!isNonNegativeSafeInteger(rawOrder)) {
      return NextResponse.json(
        { error: `items[${i}] の tier_order / tierOrder は0以上の整数である必要があります` },
        { status: 400 }
      );
    }

    normalizedItems.push({
      id: candidate.id,
      tier: candidate.tier,
      tierOrder: rawOrder,
    });
  }

  try {
    const db = getDb();
    const now = new Date();

    await Promise.all(
      normalizedItems.map((item) =>
        db
          .update(games)
          .set({
            tier: item.tier,
            tierOrder: item.tierOrder,
            updatedAt: now,
          })
          .where(eq(games.id, item.id))
      )
    );

    return NextResponse.json({
      ok: true,
      updatedCount: normalizedItems.length,
    });
  } catch (error) {
    console.error("[PATCH /api/games/tier-order]", error);
    return NextResponse.json(
      { error: "Tier順の保存に失敗しました" },
      { status: 500 }
    );
  }
}
