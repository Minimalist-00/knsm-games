import { NextRequest, NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { games, gameMemberTiers, type GameTier } from "@/db/schema";
import { ALL_MEMBER_IDS } from "@/lib/members";
import { isValidGameTier, tierToScore } from "@/lib/tier";

interface TierOrderInputItem {
  gameId?: unknown;
  id?: unknown;
  tier?: unknown;
  tier_order?: unknown;
  tierOrder?: unknown;
}

interface NormalizedTierOrderItem {
  gameId: number;
  tier: GameTier | null;
  tierOrder: number;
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

  if (typeof rawBody !== "object" || rawBody === null) {
    return NextResponse.json(
      { error: "リクエストボディが不正なオブジェクトです" },
      { status: 400 }
    );
  }

  const body = rawBody as { memberId?: unknown; items?: unknown };

  let memberId: string | null = null;
  if (body.memberId !== undefined && body.memberId !== null) {
    if (
      typeof body.memberId !== "string" ||
      !ALL_MEMBER_IDS.includes(body.memberId)
    ) {
      return NextResponse.json(
        { error: "不正な memberId が指定されました" },
        { status: 400 }
      );
    }
    memberId = body.memberId;
  }

  if (!Array.isArray(body.items)) {
    return NextResponse.json(
      { error: "items 配列を指定してください" },
      { status: 400 }
    );
  }

  const rawItems = body.items;
  if (rawItems.length === 0) {
    return NextResponse.json({
      ok: true,
      memberId,
      updatedCount: 0,
    });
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
    const rawGameId = candidate.gameId ?? candidate.id;
    if (!isPositiveSafeInteger(rawGameId)) {
      return NextResponse.json(
        { error: `items[${i}].gameId / id は正の整数である必要があります` },
        { status: 400 }
      );
    }

    if (!isValidGameTier(candidate.tier)) {
      return NextResponse.json(
        {
          error: `items[${i}].tier は "GOD" | "S" | "A" | "B" | "C" | null のいずれかである必要があります`,
        },
        { status: 400 }
      );
    }

    const rawOrder = candidate.tier_order ?? candidate.tierOrder;
    if (!isNonNegativeSafeInteger(rawOrder)) {
      return NextResponse.json(
        {
          error: `items[${i}] の tier_order / tierOrder は0以上の整数である必要があります`,
        },
        { status: 400 }
      );
    }

    normalizedItems.push({
      gameId: rawGameId,
      tier: candidate.tier,
      tierOrder: rawOrder,
    });
  }

  try {
    const db = getDb();
    const now = new Date();

    if (memberId !== null) {
      const targetGameIds = Array.from(
        new Set(normalizedItems.map((item) => item.gameId))
      );
      const existingRows = await db
        .select({ id: games.id })
        .from(games)
        .where(inArray(games.id, targetGameIds));
      const existingIdSet = new Set(existingRows.map((row) => row.id));
      const missingIds = targetGameIds.filter((id) => !existingIdSet.has(id));

      if (missingIds.length > 0) {
        return NextResponse.json(
          {
            error: `指定されたゲームが見つかりません (ID: ${missingIds.join(", ")})`,
          },
          { status: 404 }
        );
      }

      await Promise.all(
        normalizedItems.map((item) => {
          const score = tierToScore(item.tier);
          return db
            .insert(gameMemberTiers)
            .values({
              gameId: item.gameId,
              memberId,
              tier: item.tier,
              tierOrder: item.tierOrder,
              score,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [gameMemberTiers.gameId, gameMemberTiers.memberId],
              set: {
                tier: item.tier,
                tierOrder: item.tierOrder,
                score,
                updatedAt: now,
              },
            });
        })
      );
    } else {
      await Promise.all(
        normalizedItems.map((item) =>
          db
            .update(games)
            .set({
              tier: item.tier,
              tierOrder: item.tierOrder,
              updatedAt: now,
            })
            .where(eq(games.id, item.gameId))
        )
      );
    }

    return NextResponse.json({
      ok: true,
      memberId,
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
