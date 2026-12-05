import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { and, asc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "../src/db";
import { gameMemberTiers, games } from "../src/db/schema";
import { ALL_MEMBER_IDS } from "../src/lib/members";
import { tierToScore } from "../src/lib/tier";

async function main() {
  const db = getDb();

  const targetGames = await db
    .select({
      id: games.id,
      title: games.title,
      memberIds: games.memberIds,
      tier: games.tier,
      tierOrder: games.tierOrder,
    })
    .from(games)
    .where(and(eq(games.status, "played"), isNotNull(games.tier)))
    .orderBy(asc(games.id));

  console.log(`移行対象ゲーム数 (played & tierあり): ${targetGames.length}件`);

  const validMemberSet = new Set(ALL_MEMBER_IDS);
  let totalTargetRows = 0;
  let insertedCount = 0;
  let skippedCount = 0;

  for (const game of targetGames) {
    const filteredValidIds = Array.from(
      new Set((game.memberIds ?? []).filter((id) => validMemberSet.has(id)))
    );
    const effectiveMemberIds =
      filteredValidIds.length > 0 ? filteredValidIds : [...ALL_MEMBER_IDS];

    const score = tierToScore(game.tier);
    const now = new Date();

    for (const memberId of effectiveMemberIds) {
      totalTargetRows++;
      const inserted = await db
        .insert(gameMemberTiers)
        .values({
          gameId: game.id,
          memberId,
          tier: game.tier,
          tierOrder: game.tierOrder ?? 0,
          score,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [gameMemberTiers.gameId, gameMemberTiers.memberId],
        })
        .returning({ id: gameMemberTiers.id });

      if (inserted.length > 0) {
        insertedCount++;
      } else {
        skippedCount++;
      }
    }
  }

  console.log("\n=== Tierデータ移行完了サマリー ===");
  console.log(`対象ゲーム数: ${targetGames.length}件`);
  console.log(`対象メンバー評価レコード数: ${totalTargetRows}件`);
  console.log(`新規作成数: ${insertedCount}件`);
  console.log(`スキップ数 (既存): ${skippedCount}件`);
}

main().catch((err) => {
  console.error("MIGRATE_MEMBER_TIERS_FAILED:", err);
  process.exit(1);
});
