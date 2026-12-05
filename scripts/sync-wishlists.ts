import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { syncSteamWishlistsToVotes } from "../src/lib/steam-wishlist";

async function main() {
  console.log("=== Steam ウィッシュリスト → やりたいゲーム ♡ 自動同期を開始 ===");
  const summary = await syncSteamWishlistsToVotes();

  console.log("\n=== メンバー別取得結果 ===");
  for (const m of summary.members) {
    console.log(
      `- ${m.memberName} (${m.memberId}): status=${m.status}, items=${m.itemCount}${
        m.reason ? ` (${m.reason})` : ""
      }`
    );
  }

  console.log("\n=== 照合・更新サマリー ===");
  console.log(`対象「やりたい」ゲーム数: ${summary.scannedWishlistGames}件`);
  console.log(`♡追加されたゲーム数: ${summary.updatedGameCount}件`);
  console.log(`追加された♡投票総数: ${summary.addedVoteCount}件`);

  if (summary.updatedGames.length > 0) {
    console.log("\n--- 更新されたゲーム一覧 ---");
    for (const g of summary.updatedGames) {
      console.log(
        `  [${g.id}] ${g.title} (appId=${g.steamAppId}): +[${g.addedMemberIds.join(
          ", "
        )}] -> [${g.votedMemberIds.join(", ")}]`
      );
    }
  }
}

main().catch((err) => {
  console.error("SYNC_WISHLISTS_FAILED:", err);
  process.exit(1);
});
