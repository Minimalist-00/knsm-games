import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { games } from "../src/db/schema";
import { fetchSteamAppDetails } from "../src/lib/steam";

interface SeedTarget {
  appId: number;
  memo: string;
  playerCount: string;
}

const TARGET_GAMES: SeedTarget[] = [
  {
    appId: 3124540,
    memo: "ちょっとガンファイアっぽいFPS",
    playerCount: "1〜4人",
  },
  {
    appId: 1169040,
    memo: "コアキーパー × テラリアぽい / レビュー合計2.5万",
    playerCount: "",
  },
  {
    appId: 3834090,
    memo: "repoっぽい？おもろいかは怪しいって皆で言ってたやつ",
    playerCount: "1〜6人",
  },
  {
    appId: 2070270,
    memo: "ゼルダブレワイっぽいっていっとき有名になったやつ",
    playerCount: "1〜4人",
  },
  {
    appId: 2320980,
    memo: "俺的にはめっちゃ気になるし好きそうだが、まつしろ次第w",
    playerCount: "",
  },
  {
    appId: 1260320,
    memo: "せろりがしばらく前に言ってたパーティゲーム",
    playerCount: "",
  },
  {
    appId: 1836730,
    memo: "オープンワールドAPEXみたいなプレイ感のFPS（PVE）",
    playerCount: "1〜4人",
  },
  {
    appId: 2262080,
    memo: "パルみがあるゲーム 少しだけ話題になってた / ボスもいるらしい",
    playerCount: "",
  },
  {
    appId: 2444750,
    memo: "俺が好きそうな見下ろし型ハクスラ / そして俺たち大好きなローグライク",
    playerCount: "",
  },
  {
    appId: 3152750,
    memo: "マイクラみたいなゲーム。より戦闘寄りか？ / saba（がうるぐらの転生）がやってておもろそうやった！！",
    playerCount: "最大4人",
  },
  {
    appId: 1062520,
    memo: "まつしろが好きかわからんが、俺の兄が200時間やってた有名なゲーム",
    playerCount: "",
  },
  {
    appId: 3247750,
    memo: "FPS",
    playerCount: "",
  },
  {
    appId: 1805320,
    memo: "コアーキーパーみがある",
    playerCount: "1〜8人",
  },
  {
    appId: 4001890,
    memo: "釣り！！！！！！！！！！！！！！！",
    playerCount: "1〜4人",
  },
  {
    appId: 3892270,
    memo: "@のりすけ ギャンブル依存症",
    playerCount: "1〜6人",
  },
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const db = getDb();
  const summary: Array<{
    appId: number;
    action: "inserted" | "updated" | "failed";
    title?: string;
    price?: string;
    comingSoon?: boolean;
    releaseDate?: string;
    memo?: string;
    playerCount?: string;
    reason?: string;
  }> = [];

  for (let i = 0; i < TARGET_GAMES.length; i++) {
    const item = TARGET_GAMES[i];
    if (i > 0) {
      await sleep(1000);
    }

    try {
      const details = await fetchSteamAppDetails(item.appId);
      if (!details) {
        summary.push({
          appId: item.appId,
          action: "failed",
          reason: "Steam API returned no data",
        });
        continue;
      }

      const existing = await db
        .select()
        .from(games)
        .where(eq(games.steamAppId, details.steamAppId))
        .limit(1);

      const now = new Date();
      let action: "inserted" | "updated";

      if (existing.length > 0) {
        await db
          .update(games)
          .set({
            title: details.title,
            headerImage: details.headerImage,
            storeUrl: details.storeUrl,
            status: "wishlist",
            memo: item.memo,
            playerCount: item.playerCount,
            genres: details.genres,
            categories: details.categories,
            isFree: details.isFree,
            priceInitial: details.priceInitial,
            priceFinal: details.priceFinal,
            discountPercent: details.discountPercent,
            comingSoon: details.comingSoon,
            releaseDateText: details.releaseDateText,
            updatedAt: now,
            priceUpdatedAt: now,
          })
          .where(eq(games.id, existing[0].id));
        action = "updated";
      } else {
        await db.insert(games).values({
          steamAppId: details.steamAppId,
          title: details.title,
          headerImage: details.headerImage,
          storeUrl: details.storeUrl,
          status: "wishlist",
          memo: item.memo,
          playerCount: item.playerCount,
          isFavorite: false,
          genres: details.genres,
          categories: details.categories,
          isFree: details.isFree,
          priceInitial: details.priceInitial,
          priceFinal: details.priceFinal,
          discountPercent: details.discountPercent,
          comingSoon: details.comingSoon,
          releaseDateText: details.releaseDateText,
        });
        action = "inserted";
      }

      const priceLabel = details.comingSoon
        ? `発売前 (${details.releaseDateText})`
        : details.isFree
        ? "無料"
        : details.priceFinal !== null
        ? details.discountPercent > 0
          ? `¥${details.priceFinal} (-${details.discountPercent}%)`
          : `¥${details.priceFinal}`
        : "価格未定";

      summary.push({
        appId: details.steamAppId,
        action,
        title: details.title,
        price: priceLabel,
        comingSoon: details.comingSoon,
        releaseDate: details.releaseDateText,
        memo: item.memo,
        playerCount: item.playerCount,
      });

      console.log(
        `[${i + 1}/${TARGET_GAMES.length}] ${action.toUpperCase()} ${details.steamAppId}: ${details.title} (${priceLabel})`
      );
    } catch (err) {
      summary.push({
        appId: item.appId,
        action: "failed",
        reason: err instanceof Error ? err.message : String(err),
      });
      console.error(`[${i + 1}/${TARGET_GAMES.length}] FAILED ${item.appId}:`, err);
    }
  }

  const allInDb = await db.select().from(games);
  console.log("\n=== SEED SUMMARY ===");
  console.log(`Processed: ${summary.length}, Failed: ${summary.filter((s) => s.action === "failed").length}`);
  console.log(`Total rows in games table: ${allInDb.length}`);
  const missingFields = allInDb.filter(
    (g) => !g.title || !g.headerImage || !g.memo
  );
  console.log(`Rows missing title/headerImage/memo: ${missingFields.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
