import { inArray, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { candidateGames, recommendationCache } from "@/db/schema";
import { buildGameEmbeddingText, embedTexts } from "./gemini";

const STEAM_HEADERS = {
  "Accept-Language": "ja,en;q=0.5",
  "User-Agent": "KNSM-NextPlay/1.0",
};

const GENRE_TAG_NAMES = new Set([
  "アクション",
  "アドベンチャー",
  "RPG",
  "ストラテジー",
  "シミュレーション",
  "インディー",
  "カジュアル",
  "スポーツ",
  "レース",
  "MMO",
  "MMORPG",
  "ホラー",
  "サバイバル",
  "ローグライク",
  "ローグライト",
  "パズル",
  "FPS",
  "TPS",
  "シューティング",
  "オープンワールド",
  "サンドボックス",
  "クラフト",
]);

const PLAYER_CATEGORY_MAP: Record<number, string> = {
  1: "マルチプレイヤー",
  2: "シングルプレイヤー",
  9: "協力プレイ",
  20: "MMO",
  27: "クロスプラットフォームマルチ",
  36: "オンラインPvP",
  38: "オンライン協力プレイ",
  48: "LAN協力プレイ",
  49: "PvP",
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchJapaneseTagMap(): Promise<Map<number, string>> {
  const res = await fetch(
    "https://store.steampowered.com/tagdata/populartags/japanese",
    {
      headers: STEAM_HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    }
  );
  const map = new Map<number, string>();
  if (!res.ok) return map;

  const list = (await res.json()) as Array<{ tagid?: number; name?: string }>;
  if (Array.isArray(list)) {
    for (const item of list) {
      if (typeof item.tagid === "number" && typeof item.name === "string") {
        map.set(item.tagid, item.name.trim());
      }
    }
  }
  return map;
}

interface RawSearchResponse {
  results_html?: string;
}

async function fetchStoreSearchAppIds(
  sortBy: "_ASC" | "Reviews_DESC" | "Released_DESC",
  pages: number,
  pageSize = 100
): Promise<number[]> {
  const ids: number[] = [];
  for (let page = 0; page < pages; page++) {
    const start = page * pageSize;
    const url = `https://store.steampowered.com/search/results/?query=&start=${start}&count=${pageSize}&dynamic_data=&sort_by=${sortBy}&category3=38&category1=998&infinite=1&cc=jp&l=japanese`;
    try {
      const res = await fetch(url, {
        headers: STEAM_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as RawSearchResponse;
      const html = data.results_html ?? "";
      const matches = html.matchAll(/data-ds-appid="(\d+)"/g);
      let pageFound = 0;
      for (const m of matches) {
        const id = Number.parseInt(m[1], 10);
        if (Number.isSafeInteger(id) && id > 0) {
          ids.push(id);
          pageFound++;
        }
      }
      if (pageFound === 0) break;
    } catch (err) {
      console.warn(`[fetchStoreSearchAppIds] sort=${sortBy} page=${page}`, err);
    }
    await sleep(200);
  }
  return ids;
}

export interface SteamBrowseItem {
  appid?: number;
  success?: boolean;
  visible?: boolean;
  type?: number;
  name?: string;
  is_free?: boolean;
  basic_info?: {
    short_description?: string;
  };
  release?: {
    steam_release_date?: number;
    original_steam_release_date?: number;
    is_coming_soon?: boolean;
  };
  reviews?: {
    summary_filtered?: {
      review_count?: number;
      percent_positive?: number;
    };
  };
  best_purchase_option?: {
    final_price_in_cents?: string | number;
    original_price_in_cents?: string | number;
    discount_pct?: number;
  };
  assets?: {
    asset_url_format?: string;
    header?: string;
  };
  tags?: Array<{ tagid?: number; weight?: number }>;
  categories?: {
    supported_player_categoryids?: number[];
  };
}

export async function fetchSteamBrowseItems(
  appIds: number[],
  batchSize = 50
): Promise<SteamBrowseItem[]> {
  const results: SteamBrowseItem[] = [];

  for (let i = 0; i < appIds.length; i += batchSize) {
    const chunk = appIds.slice(i, i + batchSize);
    const payload = {
      ids: chunk.map((appid) => ({ appid })),
      context: { language: "japanese", country_code: "JP", steam_realm: 1 },
      data_request: {
        include_assets: true,
        include_release: true,
        include_platforms: true,
        include_all_purchase_options: true,
        include_tag_count: 12,
        include_reviews: true,
        include_basic_info: true,
      },
    };

    const url = `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(
      JSON.stringify(payload)
    )}`;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          headers: STEAM_HEADERS,
          cache: "no-store",
          signal: AbortSignal.timeout(20000),
        });
        if (!res.ok) {
          if (attempt < 2) {
            await sleep(800 * (attempt + 1));
            continue;
          }
          break;
        }
        const json = (await res.json()) as {
          response?: { store_items?: SteamBrowseItem[] };
        };
        const items = json.response?.store_items ?? [];
        results.push(...items);
        break;
      } catch (err) {
        if (attempt < 2) {
          await sleep(800 * (attempt + 1));
        } else {
          console.warn("[fetchSteamBrowseItems] batch failed:", err);
        }
      }
    }

    if (i + batchSize < appIds.length) {
      await sleep(150);
    }
  }

  return results;
}

function parseCentsToJpy(raw: string | number | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  const n = typeof raw === "number" ? raw : Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n / 100);
}

function formatReleaseDateJa(timestampSec: number | null): string {
  if (!timestampSec || !Number.isFinite(timestampSec)) return "";
  const d = new Date(timestampSec * 1000);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

function resolveHeaderImage(item: SteamBrowseItem, appId: number): string {
  const fmt = item.assets?.asset_url_format;
  const header = item.assets?.header;
  if (fmt && header) {
    const path = fmt.replace("${FILENAME}", header);
    return `https://shared.akamai.steamstatic.com/store_item_assets/${path}`;
  }
  return `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
}

export interface SyncCandidatesResult {
  mode: "full" | "incremental" | "cron";
  collectedAppIds: number;
  filteredCount: number;
  upsertedCount: number;
  newlyEmbeddedCount: number;
  totalPoolCount: number;
  cachePriceRefreshedCount?: number;
}

/**
 * recommendation_cache 内の候補ゲームの最新価格・割引率のみを高速リフレッシュする
 */
async function refreshCachedCandidatePrices(
  log: (msg: string) => void
): Promise<number> {
  const db = getDb();
  const cachedRows = await db
    .select({ steamAppId: recommendationCache.steamAppId })
    .from(recommendationCache);
  if (cachedRows.length === 0) return 0;

  const ids = cachedRows.map((r) => r.steamAppId);
  const items = await fetchSteamBrowseItems(ids, 50);
  const now = new Date();
  let updated = 0;

  for (const item of items) {
    if (!item.appid || !item.success) continue;
    const isFree = Boolean(item.is_free);
    const po = item.best_purchase_option;
    const priceInitial = isFree
      ? 0
      : parseCentsToJpy(po?.original_price_in_cents ?? po?.final_price_in_cents);
    const priceFinal = isFree ? 0 : parseCentsToJpy(po?.final_price_in_cents);
    const discountPercent = isFree ? 0 : (po?.discount_pct ?? 0);

    await db
      .update(candidateGames)
      .set({
        isFree,
        priceInitial,
        priceFinal,
        discountPercent,
        updatedAt: now,
      })
      .where(sql`${candidateGames.steamAppId} = ${item.appid}`);
    updated++;
  }

  log(`[syncCandidatePool] Refreshed prices for ${updated} cached items`);
  return updated;
}

export async function syncCandidatePool(options?: {
  mode?: "full" | "incremental" | "cron";
  maxPoolSize?: number;
  maxNewEmbeds?: number;
  log?: (msg: string) => void;
}): Promise<SyncCandidatesResult> {
  const mode = options?.mode ?? "full";
  const maxPoolSize = options?.maxPoolSize ?? 2000;
  const maxNewEmbeds = options?.maxNewEmbeds;
  const log = options?.log ?? ((msg: string) => console.log(msg));
  const db = getDb();

  log(`[syncCandidatePool] Starting in ${mode} mode...`);
  const tagMap = await fetchJapaneseTagMap();

  let cachePriceRefreshedCount = 0;
  let collectedIds: number[] = [];

  if (mode === "full") {
    const [popularIds, topRatedIds, recentIds] = await Promise.all([
      fetchStoreSearchAppIds("_ASC", 14, 100),
      fetchStoreSearchAppIds("Reviews_DESC", 14, 100),
      fetchStoreSearchAppIds("Released_DESC", 8, 100),
    ]);
    collectedIds = Array.from(
      new Set([...popularIds, ...topRatedIds, ...recentIds])
    );
  } else if (mode === "cron") {
    const [{ embeddedCount }] = await db
      .select({
        embeddedCount: sql<number>`count(*)::int`,
      })
      .from(candidateGames)
      .where(isNotNull(candidateGames.embedding));

    if (embeddedCount < 1700) {
      const [recentIds, popularIds, topRatedIds] = await Promise.all([
        fetchStoreSearchAppIds("Released_DESC", 2, 100),
        fetchStoreSearchAppIds("_ASC", 10, 100),
        fetchStoreSearchAppIds("Reviews_DESC", 10, 100),
      ]);
      collectedIds = Array.from(
        new Set([...recentIds, ...popularIds, ...topRatedIds])
      );
    } else {
      const recentIds = await fetchStoreSearchAppIds("Released_DESC", 2, 100);
      collectedIds = Array.from(new Set(recentIds));
    }

    // 既に embedding 済みかつ直近6日以内に更新済みの AppID を事前除外し、最大300件に制限
    if (collectedIds.length > 0) {
      const sixDaysAgoMs = Date.now() - 6 * 24 * 60 * 60 * 1000;
      const skipSet = new Set<number>();
      for (let i = 0; i < collectedIds.length; i += 500) {
        const sliceIds = collectedIds.slice(i, i + 500);
        const existingRows = await db
          .select({
            steamAppId: candidateGames.steamAppId,
            updatedAt: candidateGames.updatedAt,
          })
          .from(candidateGames)
          .where(
            sql`${inArray(candidateGames.steamAppId, sliceIds)} AND ${isNotNull(
              candidateGames.embedding
            )}`
          );
        for (const r of existingRows) {
          if (r.updatedAt && r.updatedAt.getTime() >= sixDaysAgoMs) {
            skipSet.add(r.steamAppId);
          }
        }
      }
      collectedIds = collectedIds
        .filter((id) => !skipSet.has(id))
        .slice(0, 300);
    }

    cachePriceRefreshedCount = await refreshCachedCandidatePrices(log);
  } else {
    const recentIds = await fetchStoreSearchAppIds("Released_DESC", 2, 100);
    collectedIds = Array.from(new Set(recentIds));
  }

  log(`[syncCandidatePool] Target AppIDs to inspect: ${collectedIds.length}`);

  const rawItems =
    collectedIds.length > 0
      ? await fetchSteamBrowseItems(collectedIds, 50)
      : [];
  const nowSec = Math.floor(Date.now() / 1000);
  const oneYearAgoSec = nowSec - 365 * 24 * 60 * 60;
  const halfYearAgoSec = nowSec - 180 * 24 * 60 * 60;

  interface ParsedCandidate {
    steamAppId: number;
    title: string;
    headerImage: string;
    shortDescription: string;
    genres: string[];
    categories: string[];
    tags: string[];
    reviewScorePercent: number;
    reviewCount: number;
    releaseTimestamp: number | null;
    releaseDateText: string;
    isFree: boolean;
    priceInitial: number | null;
    priceFinal: number | null;
    discountPercent: number;
    isRecent: boolean;
  }

  const parsedMap = new Map<number, ParsedCandidate>();

  for (const item of rawItems) {
    const appId = item.appid;
    if (!appId || !item.success || item.visible === false || !item.name) {
      continue;
    }
    if (item.release?.is_coming_soon) {
      continue;
    }

    const reviewScorePercent =
      item.reviews?.summary_filtered?.percent_positive ?? 0;
    const reviewCount = item.reviews?.summary_filtered?.review_count ?? 0;
    const releaseTimestamp =
      item.release?.steam_release_date ??
      item.release?.original_steam_release_date ??
      null;
    const isRecent =
      releaseTimestamp !== null && releaseTimestamp >= oneYearAgoSec;
    const isVeryRecent =
      releaseTimestamp !== null && releaseTimestamp >= halfYearAgoSec;

    // 好評率 70% 以上、かつ十分なレビュー数（新作は緩和）
    if (reviewScorePercent < 70) continue;
    const minReviews =
      mode === "incremental" || mode === "cron" || isVeryRecent ? 5 : 25;
    if (reviewCount < minReviews) continue;

    const tagNames = (item.tags ?? [])
      .map((t) => (t.tagid ? tagMap.get(t.tagid) : undefined))
      .filter((name): name is string => Boolean(name));

    const genres = tagNames.filter((name) => GENRE_TAG_NAMES.has(name));
    const tags = Array.from(new Set(tagNames)).slice(0, 10);
    const categories = Array.from(
      new Set(
        (item.categories?.supported_player_categoryids ?? [])
          .map((id) => PLAYER_CATEGORY_MAP[id])
          .filter((name): name is string => Boolean(name))
      )
    );

    const isFree = Boolean(item.is_free);
    const po = item.best_purchase_option;
    const priceInitial = isFree
      ? 0
      : parseCentsToJpy(po?.original_price_in_cents ?? po?.final_price_in_cents);
    const priceFinal = isFree ? 0 : parseCentsToJpy(po?.final_price_in_cents);
    const discountPercent = isFree ? 0 : (po?.discount_pct ?? 0);

    parsedMap.set(appId, {
      steamAppId: appId,
      title: item.name.trim(),
      headerImage: resolveHeaderImage(item, appId),
      shortDescription: item.basic_info?.short_description?.trim() ?? "",
      genres: genres.length > 0 ? genres.slice(0, 4) : tags.slice(0, 3),
      categories,
      tags,
      reviewScorePercent,
      reviewCount,
      releaseTimestamp,
      releaseDateText: formatReleaseDateJa(releaseTimestamp),
      isFree,
      priceInitial,
      priceFinal,
      discountPercent,
      isRecent,
    });
  }

  let candidates = Array.from(parsedMap.values());
  if (mode === "full" && candidates.length > maxPoolSize) {
    // 直近1年以内の新作を優先確保しつつ、レビュー数×好評率で上位 maxPoolSize 本に絞る
    const recent = candidates.filter((c) => c.isRecent);
    const older = candidates
      .filter((c) => !c.isRecent)
      .sort(
        (a, b) =>
          b.reviewCount * b.reviewScorePercent -
          a.reviewCount * a.reviewScorePercent
      );
    const keepRecent = recent
      .sort((a, b) => (b.releaseTimestamp ?? 0) - (a.releaseTimestamp ?? 0))
      .slice(0, Math.min(450, maxPoolSize));
    const remainingSlots = Math.max(0, maxPoolSize - keepRecent.length);
    candidates = [...keepRecent, ...older.slice(0, remainingSlots)];
  }

  log(`[syncCandidatePool] Filtered candidates: ${candidates.length}`);

  const existingEmbeddedSet = new Set<number>();
  const freshMetaSet = new Set<number>();
  const oneDayAgoMs = Date.now() - 24 * 60 * 60 * 1000;

  if (candidates.length > 0) {
    const candidateIds = candidates.map((c) => c.steamAppId);
    for (let i = 0; i < candidateIds.length; i += 500) {
      const sliceIds = candidateIds.slice(i, i + 500);
      const rows = await db
        .select({
          steamAppId: candidateGames.steamAppId,
          updatedAt: candidateGames.updatedAt,
        })
        .from(candidateGames)
        .where(
          sql`${inArray(candidateGames.steamAppId, sliceIds)} AND ${isNotNull(
            candidateGames.embedding
          )}`
        );
      for (const r of rows) {
        existingEmbeddedSet.add(r.steamAppId);
        if (r.updatedAt && r.updatedAt.getTime() >= oneDayAgoMs) {
          freshMetaSet.add(r.steamAppId);
        }
      }
    }
  }

  const needEmbeddingAll = candidates.filter(
    (c) => !existingEmbeddedSet.has(c.steamAppId)
  );
  const needEmbedding =
    typeof maxNewEmbeds === "number" && maxNewEmbeds >= 0
      ? needEmbeddingAll.slice(0, maxNewEmbeds)
      : needEmbeddingAll;
  const alreadyEmbedded = candidates.filter(
    (c) =>
      existingEmbeddedSet.has(c.steamAppId) && !freshMetaSet.has(c.steamAppId)
  );

  log(
    `[syncCandidatePool] Already embedded: ${existingEmbeddedSet.size} (meta refresh: ${alreadyEmbedded.length}), Need embedding: ${needEmbedding.length}/${needEmbeddingAll.length}`
  );

  // 既存ベクトルありの候補はメタデータ（価格・割引・レビュー等）のみ更新
  const now = new Date();
  for (let i = 0; i < alreadyEmbedded.length; i += 100) {
    const chunk = alreadyEmbedded.slice(i, i + 100);
    await db
      .insert(candidateGames)
      .values(
        chunk.map((c) => ({
          steamAppId: c.steamAppId,
          title: c.title,
          headerImage: c.headerImage,
          shortDescription: c.shortDescription,
          genres: c.genres,
          categories: c.categories,
          tags: c.tags,
          reviewScorePercent: c.reviewScorePercent,
          reviewCount: c.reviewCount,
          releaseTimestamp: c.releaseTimestamp,
          releaseDateText: c.releaseDateText,
          isFree: c.isFree,
          priceInitial: c.priceInitial,
          priceFinal: c.priceFinal,
          discountPercent: c.discountPercent,
          updatedAt: now,
        }))
      )
      .onConflictDoUpdate({
        target: candidateGames.steamAppId,
        set: {
          title: sql`excluded.title`,
          headerImage: sql`excluded.header_image`,
          shortDescription: sql`excluded.short_description`,
          genres: sql`excluded.genres`,
          categories: sql`excluded.categories`,
          tags: sql`excluded.tags`,
          reviewScorePercent: sql`excluded.review_score_percent`,
          reviewCount: sql`excluded.review_count`,
          releaseTimestamp: sql`excluded.release_timestamp`,
          releaseDateText: sql`excluded.release_date_text`,
          isFree: sql`excluded.is_free`,
          priceInitial: sql`excluded.price_initial`,
          priceFinal: sql`excluded.price_final`,
          discountPercent: sql`excluded.discount_percent`,
          updatedAt: sql`excluded.updated_at`,
        },
      });
  }

  // 未計算分を Gemini Embedding API で一括ベクトル化 & Upsert
  let newlyEmbeddedCount = 0;
  for (let i = 0; i < needEmbedding.length; i += 50) {
    const chunk = needEmbedding.slice(i, i + 50);
    const texts = chunk.map((c) =>
      buildGameEmbeddingText({
        title: c.title,
        genres: c.genres,
        categories: c.categories,
        tags: c.tags,
        shortDescription: c.shortDescription,
      })
    );
    const vectors = await embedTexts(texts);
    await db
      .insert(candidateGames)
      .values(
        chunk.map((c, idx) => ({
          steamAppId: c.steamAppId,
          title: c.title,
          headerImage: c.headerImage,
          shortDescription: c.shortDescription,
          genres: c.genres,
          categories: c.categories,
          tags: c.tags,
          reviewScorePercent: c.reviewScorePercent,
          reviewCount: c.reviewCount,
          releaseTimestamp: c.releaseTimestamp,
          releaseDateText: c.releaseDateText,
          isFree: c.isFree,
          priceInitial: c.priceInitial,
          priceFinal: c.priceFinal,
          discountPercent: c.discountPercent,
          embedding: vectors[idx],
          updatedAt: now,
        }))
      )
      .onConflictDoUpdate({
        target: candidateGames.steamAppId,
        set: {
          title: sql`excluded.title`,
          headerImage: sql`excluded.header_image`,
          shortDescription: sql`excluded.short_description`,
          genres: sql`excluded.genres`,
          categories: sql`excluded.categories`,
          tags: sql`excluded.tags`,
          reviewScorePercent: sql`excluded.review_score_percent`,
          reviewCount: sql`excluded.review_count`,
          releaseTimestamp: sql`excluded.release_timestamp`,
          releaseDateText: sql`excluded.release_date_text`,
          isFree: sql`excluded.is_free`,
          priceInitial: sql`excluded.price_initial`,
          priceFinal: sql`excluded.price_final`,
          discountPercent: sql`excluded.discount_percent`,
          embedding: sql`excluded.embedding`,
          updatedAt: sql`excluded.updated_at`,
        },
      });

    newlyEmbeddedCount += chunk.length;
    log(
      `[syncCandidatePool] Embedded & upserted ${newlyEmbeddedCount}/${needEmbedding.length}`
    );
    if (i + 50 < needEmbedding.length) {
      await sleep(1500);
    }
  }

  const [{ cnt }] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(candidateGames);

  return {
    mode,
    collectedAppIds: collectedIds.length,
    filteredCount: candidates.length,
    upsertedCount: candidates.length,
    newlyEmbeddedCount,
    totalPoolCount: cnt,
    cachePriceRefreshedCount,
  };
}
