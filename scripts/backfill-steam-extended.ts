import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { asc, eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { games } from "../src/db/schema";
import {
  fetchSteamReviewSummary,
  fetchSteamUserTags,
  fetchSteamUserTagsBatch,
} from "../src/lib/steam-extended";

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
      userTags: games.userTags,
    })
    .from(games)
    .orderBy(asc(games.id));

  console.log(`対象ゲーム数: ${allGames.length}件`);

  console.log("IStoreBrowseService でユーザータグを一括取得中...");
  const batchTagsMap = await fetchSteamUserTagsBatch(
    allGames.map((g) => g.steamAppId)
  );
  console.log(`バッチ取得応答件数: ${batchTagsMap.size}件`);

  let tagsPopulatedCount = 0;
  let reviewSummaryPopulatedCount = 0;
  let reviewCountPopulatedCount = 0;
  let fallbackUsedCount = 0;
  let failedCount = 0;

  const samples: Array<{
    steamAppId: number;
    title: string;
    userTags: string[];
    reviewSummary: string | null;
    reviewPercent: number | null;
    reviewCount: number | null;
  }> = [];

  for (let i = 0; i < allGames.length; i++) {
    const game = allGames[i];

    if (i > 0) {
      // レート制限配慮: 280ms 間隔
      await sleep(280);
    }

    try {
      let tags = batchTagsMap.get(game.steamAppId) ?? [];
      if (tags.length === 0) {
        fallbackUsedCount++;
        tags = await fetchSteamUserTags(game.steamAppId);
      }

      const finalTags = tags.length > 0 ? tags : game.userTags ?? [];
      const review = await fetchSteamReviewSummary(game.steamAppId);

      await db
        .update(games)
        .set({
          userTags: finalTags,
          reviewSummary: review.reviewSummary,
          reviewPercent: review.reviewPercent,
          reviewCount: review.reviewCount,
          updatedAt: new Date(),
        })
        .where(eq(games.id, game.id));

      if (finalTags.length > 0) tagsPopulatedCount++;
      if (review.reviewSummary !== null) reviewSummaryPopulatedCount++;
      if (review.reviewCount !== null) reviewCountPopulatedCount++;

      if (samples.length < 5) {
        samples.push({
          steamAppId: game.steamAppId,
          title: game.title,
          userTags: finalTags.slice(0, 5),
          reviewSummary: review.reviewSummary,
          reviewPercent: review.reviewPercent,
          reviewCount: review.reviewCount,
        });
      }
    } catch (err) {
      failedCount++;
      console.error(
        `[FAILED] AppID=${game.steamAppId} (${game.title}):`,
        err instanceof Error ? err.message : err
      );
    }
  }

  console.log("\n=== バックフィル完了サマリー ===");
  console.log(`全ゲーム数: ${allGames.length}件`);
  console.log(`タグ取得済み: ${tagsPopulatedCount}件 (HTMLフォールバック試行: ${fallbackUsedCount}件)`);
  console.log(`レビュー評価(9種日本語)取得済み: ${reviewSummaryPopulatedCount}件`);
  console.log(`レビュー件数/好評率取得済み: ${reviewCountPopulatedCount}件`);
  console.log(`失敗件数: ${failedCount}件`);
  console.log("\n=== サンプル (先頭5件) ===");
  console.log(JSON.stringify(samples, null, 2));
}

main().catch((err) => {
  console.error("BACKFILL_FAILED:", err);
  process.exit(1);
});
