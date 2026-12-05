import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { games } from "@/db/schema";
import {
  ALL_MEMBER_IDS,
  MEMBERS,
  STEAM_MEMBER_URLS,
  type MemberConfig,
} from "@/lib/members";

const DEFAULT_FETCH_TIMEOUT_MS = 8000;
const INTERACTIVE_FETCH_TIMEOUT_MS = 3500;
const WISHLIST_CACHE_TTL_MS = 5 * 60 * 1000;

const FETCH_HEADERS = {
  "User-Agent": "KNSM-NextPlay/1.0",
  Accept: "application/json",
};

interface SteamWishlistItem {
  appid?: unknown;
}

interface SteamWishlistApiResponse {
  response?: {
    items?: SteamWishlistItem[];
  };
}

export interface MemberWishlistFetchResult {
  memberId: string;
  memberName: string;
  steamId64: string;
  status: "ok" | "private_or_empty" | "error";
  appIds: Set<number>;
  itemCount: number;
  reason?: string;
}

export interface WishlistSyncGameUpdate {
  id: number;
  steamAppId: number;
  title: string;
  addedMemberIds: string[];
  votedMemberIds: string[];
}

export interface WishlistSyncSummary {
  members: Array<{
    memberId: string;
    memberName: string;
    status: "ok" | "private_or_empty" | "error";
    itemCount: number;
    reason?: string;
  }>;
  scannedWishlistGames: number;
  updatedGameCount: number;
  addedVoteCount: number;
  updatedGames: WishlistSyncGameUpdate[];
  syncedAt: string;
}

let cachedWishlists: {
  fetchedAt: number;
  data: MemberWishlistFetchResult[];
} | null = null;
let inFlightWishlistFetch: Promise<MemberWishlistFetchResult[]> | null = null;

/**
 * 単一メンバーの Steam ウィッシュリスト（APIキー不要エンドポイント）を取得する。
 * 非公開・空・HTTPエラー・タイムアウト時は例外を投げず安全に空 Set として返す。
 */
export async function fetchMemberWishlistAppIds(
  member: MemberConfig,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<MemberWishlistFetchResult> {
  const url = STEAM_MEMBER_URLS.wishlistApi(member);

  try {
    const res = await fetch(url, {
      headers: FETCH_HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const reason = `HTTP ${res.status}`;
      console.warn(
        `[steam-wishlist] ${member.name} (${member.id}) の取得に失敗: ${reason}`
      );
      return {
        memberId: member.id,
        memberName: member.name,
        steamId64: member.steamId64,
        status: "error",
        appIds: new Set<number>(),
        itemCount: 0,
        reason,
      };
    }

    const json = (await res.json()) as SteamWishlistApiResponse;
    const items = json?.response?.items;

    if (!Array.isArray(items) || items.length === 0) {
      const reason = !Array.isArray(items)
        ? "非公開またはitems未返却"
        : "ウィッシュリストが空";
      console.info(
        `[steam-wishlist] ${member.name} (${member.id}) をスキップ: ${reason}`
      );
      return {
        memberId: member.id,
        memberName: member.name,
        steamId64: member.steamId64,
        status: "private_or_empty",
        appIds: new Set<number>(),
        itemCount: 0,
        reason,
      };
    }

    const appIds = new Set<number>();
    for (const item of items) {
      if (
        item &&
        typeof item.appid === "number" &&
        Number.isSafeInteger(item.appid) &&
        item.appid > 0
      ) {
        appIds.add(item.appid);
      }
    }

    console.info(
      `[steam-wishlist] ${member.name} (${member.id}) から ${appIds.size} 件のウィッシュリストを取得`
    );

    return {
      memberId: member.id,
      memberName: member.name,
      steamId64: member.steamId64,
      status: appIds.size > 0 ? "ok" : "private_or_empty",
      appIds,
      itemCount: appIds.size,
      ...(appIds.size === 0 ? { reason: "有効なappidなし" } : {}),
    };
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : "Unknown fetch error";
    console.warn(
      `[steam-wishlist] ${member.name} (${member.id}) の取得で例外発生（スキップ）: ${reason}`
    );
    return {
      memberId: member.id,
      memberName: member.name,
      steamId64: member.steamId64,
      status: "error",
      appIds: new Set<number>(),
      itemCount: 0,
      reason,
    };
  }
}

/**
 * KNSM 4人分の Steam ウィッシュリストを並列取得する。
 * useCache: true の場合は短期インメモリキャッシュ（5分）を利用する。
 */
export async function fetchAllMemberWishlists(options?: {
  useCache?: boolean;
  timeoutMs?: number;
}): Promise<MemberWishlistFetchResult[]> {
  const useCache = options?.useCache ?? false;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

  if (
    useCache &&
    cachedWishlists &&
    Date.now() - cachedWishlists.fetchedAt < WISHLIST_CACHE_TTL_MS
  ) {
    return cachedWishlists.data;
  }

  if (useCache && inFlightWishlistFetch) {
    return inFlightWishlistFetch;
  }

  const fetchPromise = Promise.all(
    MEMBERS.map((member) => fetchMemberWishlistAppIds(member, timeoutMs))
  ).then((results) => {
    cachedWishlists = {
      fetchedAt: Date.now(),
      data: results,
    };
    return results;
  });

  if (useCache) {
    inFlightWishlistFetch = fetchPromise.finally(() => {
      inFlightWishlistFetch = null;
    });
    return inFlightWishlistFetch;
  }

  return fetchPromise;
}

/**
 * 指定された steamAppId を Steam ウィッシュリストに入れているメンバーID一覧を返す。
 * 新規ゲーム追加時の即時反映向け（短期キャッシュ＋短タイムアウト、失敗時は空配列）。
 */
export async function findWishlistMatchedMemberIds(
  steamAppId: number,
  options?: { timeoutMs?: number }
): Promise<string[]> {
  if (!Number.isSafeInteger(steamAppId) || steamAppId <= 0) {
    return [];
  }

  try {
    const results = await fetchAllMemberWishlists({
      useCache: true,
      timeoutMs: options?.timeoutMs ?? INTERACTIVE_FETCH_TIMEOUT_MS,
    });

    const matchedSet = new Set<string>();
    for (const r of results) {
      if (r.appIds.has(steamAppId)) {
        matchedSet.add(r.memberId);
      }
    }

    return ALL_MEMBER_IDS.filter((id) => matchedSet.has(id));
  } catch (err) {
    console.warn(
      `[steam-wishlist] findWishlistMatchedMemberIds(${steamAppId}) failed:`,
      err
    );
    return [];
  }
}

/**
 * KNSM 4人の Steam ウィッシュリストを取得し、アプリ内の「やりたい（status = 'wishlist'）」ゲームと照合して
 * voted_member_ids に該当メンバーを自動追加する（既存の♡投票は絶対に削除しない）。
 */
export async function syncSteamWishlistsToVotes(options?: {
  timeoutMs?: number;
}): Promise<WishlistSyncSummary> {
  const memberWishlists = await fetchAllMemberWishlists({
    useCache: false,
    timeoutMs: options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS,
  });

  const db = getDb();
  const wishlistGames = await db
    .select({
      id: games.id,
      steamAppId: games.steamAppId,
      title: games.title,
      votedMemberIds: games.votedMemberIds,
    })
    .from(games)
    .where(eq(games.status, "wishlist"));

  const validMemberSet = new Set(ALL_MEMBER_IDS);
  const updatedGames: WishlistSyncGameUpdate[] = [];
  let addedVoteCount = 0;

  for (const game of wishlistGames) {
    if (!Number.isSafeInteger(game.steamAppId) || game.steamAppId <= 0) {
      continue;
    }

    const currentValidIds = (game.votedMemberIds ?? []).filter((id) =>
      validMemberSet.has(id)
    );
    const nextSet = new Set<string>(currentValidIds);
    const addedMemberIds: string[] = [];

    for (const memberResult of memberWishlists) {
      if (
        memberResult.appIds.has(game.steamAppId) &&
        !nextSet.has(memberResult.memberId)
      ) {
        nextSet.add(memberResult.memberId);
        addedMemberIds.push(memberResult.memberId);
      }
    }

    if (addedMemberIds.length === 0) {
      continue;
    }

    // KNSM 順で正規化して保存（既存の手動♡は保持）
    const nextVotedMemberIds = ALL_MEMBER_IDS.filter((id) => nextSet.has(id));

    await db
      .update(games)
      .set({
        votedMemberIds: nextVotedMemberIds,
        isFavorite: nextVotedMemberIds.length > 0,
        updatedAt: new Date(),
      })
      .where(eq(games.id, game.id));

    addedVoteCount += addedMemberIds.length;
    updatedGames.push({
      id: game.id,
      steamAppId: game.steamAppId,
      title: game.title,
      addedMemberIds,
      votedMemberIds: nextVotedMemberIds,
    });
  }

  return {
    members: memberWishlists.map((m) => ({
      memberId: m.memberId,
      memberName: m.memberName,
      status: m.status,
      itemCount: m.itemCount,
      ...(m.reason ? { reason: m.reason } : {}),
    })),
    scannedWishlistGames: wishlistGames.length,
    updatedGameCount: updatedGames.length,
    addedVoteCount,
    updatedGames,
    syncedAt: new Date().toISOString(),
  };
}
