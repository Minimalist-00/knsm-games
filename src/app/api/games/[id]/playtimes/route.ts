import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { games, gamePlaytimes } from "@/db/schema";
import { ALL_MEMBER_IDS, MEMBERS } from "@/lib/members";
import type { GamePlaytimeItem, GamePlaytimesResponse } from "@/types/game";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const STEAM_FETCH_TIMEOUT_MS = 8000;

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getLatestIsoTimestamp(dates: Array<Date | null | undefined>): string | null {
  let latestMs: number | null = null;
  for (const d of dates) {
    if (!d) continue;
    const ms = d.getTime();
    if (Number.isFinite(ms) && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }
  }
  return latestMs !== null ? new Date(latestMs).toISOString() : null;
}

interface SteamOwnedGameEntry {
  appid?: unknown;
  playtime_forever?: unknown;
}

interface SteamOwnedGamesApiResponse {
  response?: {
    games?: SteamOwnedGameEntry[];
  };
}

type FetchPlaytimeResult =
  | { ok: true; playtimeMinutes: number | null }
  | { ok: false };

async function fetchMemberSteamPlaytime(
  apiKey: string,
  steamId64: string,
  steamAppId: number
): Promise<FetchPlaytimeResult> {
  const inputJson = JSON.stringify({
    steamid: steamId64,
    include_played_free_games: true,
    include_free_sub: true,
    appids_filter: [steamAppId],
  });
  const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(
    apiKey
  )}&input_json=${encodeURIComponent(inputJson)}`;

  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(STEAM_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { ok: false };
    }

    const json = (await res.json()) as SteamOwnedGamesApiResponse;
    const gamesList = json?.response?.games;

    if (!Array.isArray(gamesList) || gamesList.length === 0) {
      return { ok: true, playtimeMinutes: null };
    }

    const matched = gamesList.find((g) => g?.appid === steamAppId);

    if (
      matched &&
      typeof matched.playtime_forever === "number" &&
      Number.isFinite(matched.playtime_forever)
    ) {
      return {
        ok: true,
        playtimeMinutes: Math.max(0, Math.round(matched.playtime_forever)),
      };
    }

    return { ok: true, playtimeMinutes: null };
  } catch {
    return { ok: false };
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = parseId(rawId);

  if (!id) {
    return NextResponse.json({ error: "不正なIDです" }, { status: 400 });
  }

  try {
    const db = getDb();
    const [game] = await db
      .select({
        id: games.id,
        steamAppId: games.steamAppId,
      })
      .from(games)
      .where(eq(games.id, id))
      .limit(1);

    if (!game) {
      return NextResponse.json(
        { error: "ゲームが見つかりませんでした" },
        { status: 404 }
      );
    }

    const refreshParam = request.nextUrl.searchParams.get("refresh");
    const forceRefresh = refreshParam === "1" || refreshParam === "true";

    const existingRows = await db
      .select()
      .from(gamePlaytimes)
      .where(eq(gamePlaytimes.gameId, id));

    const existingByMember = new Map(
      existingRows.map((row) => [row.memberId, row])
    );

    const apiKey = process.env.STEAM_WEB_API_KEY?.trim() || "";
    const apiKeyConfigured = apiKey.length > 0;
    const nowMs = Date.now();

    const hasAllMembersInCache = ALL_MEMBER_IDS.every((memberId) =>
      existingByMember.has(memberId)
    );
    const allWithinCacheTtl =
      hasAllMembersInCache &&
      ALL_MEMBER_IDS.every((memberId) => {
        const row = existingByMember.get(memberId);
        if (!row) return false;
        return nowMs - row.updatedAt.getTime() <= SIX_HOURS_MS;
      });

    if (!forceRefresh && allWithinCacheTtl) {
      const playtimes: GamePlaytimeItem[] = ALL_MEMBER_IDS.map((memberId) => {
        const row = existingByMember.get(memberId)!;
        return {
          memberId,
          playtimeMinutes: row.playtimeMinutes,
          updatedAt: row.updatedAt.toISOString(),
        };
      });

      const body: GamePlaytimesResponse = {
        gameId: game.id,
        steamAppId: game.steamAppId,
        cached: true,
        apiKeyConfigured,
        updatedAt: getLatestIsoTimestamp(
          ALL_MEMBER_IDS.map((memberId) => existingByMember.get(memberId)?.updatedAt)
        ),
        playtimes,
      };

      return NextResponse.json(body);
    }

    if (!apiKeyConfigured) {
      const playtimes: GamePlaytimeItem[] = ALL_MEMBER_IDS.map((memberId) => {
        const row = existingByMember.get(memberId);
        return {
          memberId,
          playtimeMinutes: row ? row.playtimeMinutes : null,
          updatedAt: row ? row.updatedAt.toISOString() : null,
        };
      });

      const body: GamePlaytimesResponse = {
        gameId: game.id,
        steamAppId: game.steamAppId,
        cached: false,
        apiKeyConfigured: false,
        updatedAt: getLatestIsoTimestamp(
          ALL_MEMBER_IDS.map((memberId) => existingByMember.get(memberId)?.updatedAt)
        ),
        playtimes,
      };

      return NextResponse.json(body);
    }

    const fetchResults = await Promise.all(
      MEMBERS.map(async (member) => {
        const result = await fetchMemberSteamPlaytime(
          apiKey,
          member.steamId64,
          game.steamAppId
        );
        return { memberId: member.id, result };
      })
    );

    const fetchedAt = new Date();
    const updatedByMember = new Map(existingByMember);

    await Promise.all(
      fetchResults.map(async ({ memberId, result }) => {
        if (!result.ok) {
          return;
        }

        const existing = existingByMember.get(memberId);
        if (existing) {
          const [updated] = await db
            .update(gamePlaytimes)
            .set({
              playtimeMinutes: result.playtimeMinutes,
              updatedAt: fetchedAt,
            })
            .where(
              and(
                eq(gamePlaytimes.gameId, game.id),
                eq(gamePlaytimes.memberId, memberId)
              )
            )
            .returning();

          if (updated) {
            updatedByMember.set(memberId, updated);
          }
        } else {
          const [upserted] = await db
            .insert(gamePlaytimes)
            .values({
              gameId: game.id,
              memberId,
              playtimeMinutes: result.playtimeMinutes,
              updatedAt: fetchedAt,
            })
            .onConflictDoUpdate({
              target: [gamePlaytimes.gameId, gamePlaytimes.memberId],
              set: {
                playtimeMinutes: result.playtimeMinutes,
                updatedAt: fetchedAt,
              },
            })
            .returning();

          if (upserted) {
            updatedByMember.set(memberId, upserted);
          }
        }
      })
    );

    const playtimes: GamePlaytimeItem[] = ALL_MEMBER_IDS.map((memberId) => {
      const row = updatedByMember.get(memberId);
      return {
        memberId,
        playtimeMinutes: row ? row.playtimeMinutes : null,
        updatedAt: row ? row.updatedAt.toISOString() : null,
      };
    });

    const body: GamePlaytimesResponse = {
      gameId: game.id,
      steamAppId: game.steamAppId,
      cached: false,
      apiKeyConfigured: true,
      updatedAt: getLatestIsoTimestamp(
        ALL_MEMBER_IDS.map((memberId) => updatedByMember.get(memberId)?.updatedAt)
      ),
      playtimes,
    };

    return NextResponse.json(body);
  } catch (error) {
    console.error("[GET /api/games/[id]/playtimes]", error);
    return NextResponse.json(
      { error: "プレイ時間の取得に失敗しました" },
      { status: 500 }
    );
  }
}
