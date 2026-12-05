import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { asc, eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { games } from "../src/db/schema";
import { fetchSteamReviewSummary } from "../src/lib/steam-extended";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const db = getDb();
  const allGames = await db
    .select({
      id: games.id,
      steamAppId: games.steamAppId,
      title: games.title,
      status: games.status,
      reviewSummary: games.reviewSummary,
      reviewPercent: games.reviewPercent,
      reviewCount: games.reviewCount,
    })
    .from(games)
    .orderBy(asc(games.id));

  console.log(
    `=== グローバル Steam 好評率バックフィル開始（対象: ${allGames.length}件）===`
  );

  let updatedCount = 0;
  let unchangedCount = 0;
  let failedCount = 0;

  const CONCURRENCY = 4;
  for (let i = 0; i < allGames.length; i += CONCURRENCY) {
    const batch = allGames.slice(i, i + CONCURRENCY);

    await Promise.all(
      batch.map(async (game) => {
        try {
          const info = await fetchSteamReviewSummary(game.steamAppId);
          const changed =
            game.reviewSummary !== info.reviewSummary ||
            game.reviewPercent !== info.reviewPercent ||
            game.reviewCount !== info.reviewCount;

          await db
            .update(games)
            .set({
              reviewSummary: info.reviewSummary,
              reviewPercent: info.reviewPercent,
              reviewCount: info.reviewCount,
              updatedAt: new Date(),
            })
            .where(eq(games.id, game.id));

          if (changed) {
            updatedCount++;
            console.log(
              `[UPDATED] #${game.id} ${game.title} (${game.steamAppId}): ` +
                `${game.reviewSummary ?? "-"} ${game.reviewPercent ?? "-"}% (${game.reviewCount ?? 0}) -> ` +
                `${info.reviewSummary ?? "-"} ${info.reviewPercent ?? "-"}% (${info.reviewCount ?? 0})`
            );
          } else {
            unchangedCount++;
          }
        } catch (err) {
          failedCount++;
          console.error(
            `[FAILED] #${game.id} ${game.title} (${game.steamAppId}):`,
            err instanceof Error ? err.message : err
          );
        }
      })
    );

    if (i + CONCURRENCY < allGames.length) {
      await sleep(150);
    }
  }

  console.log("\n=== バックフィル完了サマリー ===");
  console.log(`対象総数: ${allGames.length}件`);
  console.log(`更新あり: ${updatedCount}件`);
  console.log(`変更なし: ${unchangedCount}件`);
  console.log(`失敗: ${failedCount}件`);
}

main().catch((err) => {
  console.error("BACKFILL_GLOBAL_REVIEWS_FAILED:", err);
  process.exit(1);
});
