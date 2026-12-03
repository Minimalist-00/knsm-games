import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { games } from "@/db/schema";
import { fetchSteamAppDetails } from "@/lib/steam";
import {
  fetchSteamReviewSummary,
  fetchSteamUserTags,
  fetchSteamUserTagsBatch,
} from "@/lib/steam-extended";

export const maxDuration = 60;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
    const db = getDb();
    const allGames = await db.select().from(games);

    const userTagsMap = await fetchSteamUserTagsBatch(
      allGames.map((g) => g.steamAppId)
    ).catch(() => new Map<number, string[]>());

    let updatedCount = 0;
    let failedCount = 0;
    const errors: Array<{ steamAppId: number; title: string; reason: string }> =
      [];

    for (let i = 0; i < allGames.length; i++) {
      const game = allGames[i];

      if (i > 0) {
        // Steam API レート制限対策: 1件あたり1秒ウェイト
        await sleep(1000);
      }

      try {
        const [details, reviewInfo] = await Promise.all([
          fetchSteamAppDetails(game.steamAppId),
          fetchSteamReviewSummary(game.steamAppId).catch(() => null),
        ]);
        if (!details) {
          failedCount++;
          errors.push({
            steamAppId: game.steamAppId,
            title: game.title,
            reason: "Not found on Steam",
          });
          continue;
        }

        const batchTags = userTagsMap.get(game.steamAppId) ?? [];
        let nextUserTags = game.userTags ?? [];
        if (batchTags.length > 0) {
          nextUserTags = batchTags;
        } else if (nextUserTags.length === 0) {
          const fallbackTags = await fetchSteamUserTags(game.steamAppId).catch(
            () => [] as string[]
          );
          if (fallbackTags.length > 0) {
            nextUserTags = fallbackTags;
          }
        }

        const now = new Date();
        await db
          .update(games)
          .set({
            title: details.title,
            headerImage: details.headerImage,
            genres: details.genres,
            categories: details.categories,
            playerCount: details.playerCount,
            isFree: details.isFree,
            priceInitial: details.priceInitial,
            priceFinal: details.priceFinal,
            discountPercent: details.discountPercent,
            comingSoon: details.comingSoon,
            releaseDateText: details.releaseDateText,
            supportsWindows: details.supportsWindows,
            supportsMac: details.supportsMac,
            userTags: nextUserTags,
            ...(reviewInfo
              ? {
                  reviewSummary: reviewInfo.reviewSummary,
                  reviewPercent: reviewInfo.reviewPercent,
                  reviewCount: reviewInfo.reviewCount,
                }
              : {}),
            priceUpdatedAt: now,
            updatedAt: now,
          })
          .where(eq(games.id, game.id));

        updatedCount++;
      } catch (err) {
        failedCount++;
        errors.push({
          steamAppId: game.steamAppId,
          title: game.title,
          reason: err instanceof Error ? err.message : "Unknown error",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      total: allGames.length,
      updated: updatedCount,
      failed: failedCount,
      errors,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[POST /api/cron/sync-steam]", error);
    return NextResponse.json(
      { error: "Steam同期処理に失敗しました" },
      { status: 500 }
    );
  }
}
