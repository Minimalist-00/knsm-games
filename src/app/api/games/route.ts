import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  games,
  gameMemberTiers,
  gamePublicColumns,
  recommendationCache,
  type GameStatus,
} from "@/db/schema";
import { extractSteamAppId, fetchSteamAppDetails } from "@/lib/steam";
import {
  fetchSteamReviewSummary,
  fetchSteamUserTags,
} from "@/lib/steam-extended";
import { ALL_MEMBER_IDS, MEMBERS } from "@/lib/members";
import { findWishlistMatchedMemberIds } from "@/lib/steam-wishlist";
import { calculateAverageTierSummary } from "@/lib/tier";
import type { MemberTierInfo } from "@/types/game";

export async function GET() {
  try {
    const db = getDb();
    const [list, memberTierRows] = await Promise.all([
      db
        .select(gamePublicColumns)
        .from(games)
        .orderBy(desc(games.createdAt)),
      db
        .select({
          gameId: gameMemberTiers.gameId,
          memberId: gameMemberTiers.memberId,
          tier: gameMemberTiers.tier,
          tierOrder: gameMemberTiers.tierOrder,
          score: gameMemberTiers.score,
        })
        .from(gameMemberTiers),
    ]);

    const tiersByGameId = new Map<number, Map<string, MemberTierInfo>>();
    for (const row of memberTierRows) {
      let byMember = tiersByGameId.get(row.gameId);
      if (!byMember) {
        byMember = new Map<string, MemberTierInfo>();
        tiersByGameId.set(row.gameId, byMember);
      }
      byMember.set(row.memberId, {
        memberId: row.memberId,
        tier: row.tier ?? null,
        tierOrder: row.tierOrder ?? 0,
        score: row.score ?? null,
      });
    }

    const enrichedGames = list.map((game) => {
      const byMember = tiersByGameId.get(game.id);
      const memberTiers: MemberTierInfo[] = MEMBERS.map((member) => {
        const existing = byMember?.get(member.id);
        return (
          existing ?? {
            memberId: member.id,
            tier: null,
            tierOrder: 0,
            score: null,
          }
        );
      });

      const effectiveMemberIds =
        game.memberIds && game.memberIds.length > 0
          ? game.memberIds
          : ALL_MEMBER_IDS;

      const { averageScore, averageTier, ratedCount } =
        calculateAverageTierSummary(memberTiers, effectiveMemberIds);

      return {
        ...game,
        memberTiers,
        averageScore,
        averageTier,
        ratedCount,
      };
    });

    return NextResponse.json({ games: enrichedGames });
  } catch (error) {
    console.error("[GET /api/games]", error);
    return NextResponse.json(
      { error: "ゲーム一覧の取得に失敗しました" },
      { status: 500 }
    );
  }
}

interface CreateGameBody {
  input?: string;
  steamAppId?: number;
  status?: GameStatus;
  memo?: string;
  memoAuthorId?: string;
  playerCount?: string;
  maxPlayers?: number | null;
  memberIds?: string[];
  votedByMemberId?: string;
  votedMemberIds?: string[];
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreateGameBody;
    const appId =
      typeof body.steamAppId === "number" && body.steamAppId > 0
        ? body.steamAppId
        : extractSteamAppId(body.input ?? "");

    if (!appId) {
      return NextResponse.json(
        { error: "有効なSteam URLまたはAppIDを指定してください" },
        { status: 400 }
      );
    }

    const db = getDb();

    // 重複チェック
    const existing = await db
      .select(gamePublicColumns)
      .from(games)
      .where(eq(games.steamAppId, appId))
      .limit(1);

    if (existing.length > 0) {
      const existingGame = existing[0];
      const listLabel =
        existingGame.status === "played" ? "プレイ済み" : "やりたいゲーム";
      return NextResponse.json(
        {
          error: `「${existingGame.title}」はすでに「${listLabel}」に登録されています`,
          existing: existingGame,
        },
        { status: 409 }
      );
    }

    const details = await fetchSteamAppDetails(appId);
    if (!details) {
      return NextResponse.json(
        { error: "Steamからゲーム情報を取得できませんでした" },
        { status: 404 }
      );
    }

    // Steam側が別AppIDにリダイレクトした場合の重複も念のためチェック
    if (details.steamAppId !== appId) {
      const existingByResolved = await db
        .select(gamePublicColumns)
        .from(games)
        .where(eq(games.steamAppId, details.steamAppId))
        .limit(1);
      if (existingByResolved.length > 0) {
        const existingGame = existingByResolved[0];
        const listLabel =
          existingGame.status === "played" ? "プレイ済み" : "やりたいゲーム";
        return NextResponse.json(
          {
            error: `「${existingGame.title}」はすでに「${listLabel}」に登録されています`,
            existing: existingGame,
          },
          { status: 409 }
        );
      }
    }

    const status: GameStatus =
      body.status === "played" ? "played" : "wishlist";
    const memo = typeof body.memo === "string" ? body.memo.trim() : "";
    const playerCount = details.playerCount;
    const maxPlayers =
      typeof body.maxPlayers === "number" &&
      Number.isInteger(body.maxPlayers) &&
      body.maxPlayers >= 1 &&
      body.maxPlayers <= 64
        ? body.maxPlayers
        : details.maxPlayers;
    const memberIds = Array.isArray(body.memberIds)
      ? body.memberIds.filter((id) => ALL_MEMBER_IDS.includes(id))
      : [...ALL_MEMBER_IDS];

    // 「やりたい」登録時、現在のメンバーIDを自動投票に反映
    let votedMemberIds: string[] = [];
    if (status === "wishlist") {
      if (Array.isArray(body.votedMemberIds)) {
        const validSet = new Set(
          body.votedMemberIds.filter((id) => ALL_MEMBER_IDS.includes(id))
        );
        votedMemberIds = ALL_MEMBER_IDS.filter((id) => validSet.has(id));
      } else if (
        typeof body.votedByMemberId === "string" &&
        ALL_MEMBER_IDS.includes(body.votedByMemberId)
      ) {
        votedMemberIds = [body.votedByMemberId];
      }
    }

    const memoAuthorId =
      typeof body.memoAuthorId === "string" &&
      ALL_MEMBER_IDS.includes(body.memoAuthorId)
        ? body.memoAuthorId
        : typeof body.votedByMemberId === "string" &&
          ALL_MEMBER_IDS.includes(body.votedByMemberId)
        ? body.votedByMemberId
        : null;
    const memberMemos: Record<string, string> =
      memo && memoAuthorId ? { [memoAuthorId]: memo } : {};

    const [userTags, reviewInfo, wishlistMatchedMemberIds] = await Promise.all([
      fetchSteamUserTags(details.steamAppId).catch(() => [] as string[]),
      fetchSteamReviewSummary(details.steamAppId).catch(() => ({
        reviewSummary: null,
        reviewPercent: null,
        reviewCount: null,
      })),
      status === "wishlist"
        ? findWishlistMatchedMemberIds(details.steamAppId).catch(
            () => [] as string[]
          )
        : Promise.resolve([] as string[]),
    ]);

    if (status === "wishlist" && wishlistMatchedMemberIds.length > 0) {
      const mergedVotes = new Set<string>([
        ...votedMemberIds,
        ...wishlistMatchedMemberIds,
      ]);
      votedMemberIds = ALL_MEMBER_IDS.filter((id) => mergedVotes.has(id));
    }

    const [inserted] = await db
      .insert(games)
      .values({
        steamAppId: details.steamAppId,
        title: details.title,
        headerImage: details.headerImage,
        storeUrl: details.storeUrl,
        status,
        memo,
        memberMemos,
        playerCount,
        maxPlayers,
        memberIds,
        votedMemberIds,
        isFavorite: votedMemberIds.length > 0,
        genres: details.genres,
        categories: details.categories,
        isFree: details.isFree,
        priceInitial: details.priceInitial,
        priceFinal: details.priceFinal,
        discountPercent: details.discountPercent,
        comingSoon: details.comingSoon,
        releaseDateText: details.releaseDateText,
        supportsWindows: details.supportsWindows,
        supportsMac: details.supportsMac,
        userTags,
        reviewSummary: reviewInfo.reviewSummary,
        reviewPercent: reviewInfo.reviewPercent,
        reviewCount: reviewInfo.reviewCount,
      })
      .returning(gamePublicColumns);

    await db
      .delete(recommendationCache)
      .where(eq(recommendationCache.steamAppId, details.steamAppId));

    return NextResponse.json({ game: inserted }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/games]", error);
    return NextResponse.json(
      { error: "ゲームの登録に失敗しました" },
      { status: 500 }
    );
  }
}
