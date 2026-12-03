import { eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  candidateGames,
  dismissedRecommendations,
  games,
  recommendationCache,
} from "@/db/schema";
import type { RecommendationItem } from "@/types/game";
import { buildGameEmbeddingText, embedTexts } from "./gemini";
import {
  fetchJapaneseTagMap,
  fetchSteamBrowseItems,
} from "./candidates-sync";

const MAX_CACHE_ITEMS = 60;

function l2Normalize(vec: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) {
    norm += vec[i] * vec[i];
  }
  const len = Math.sqrt(norm);
  if (len === 0) return vec;
  const out = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = vec[i] / len;
  }
  return out;
}

function dotProduct(a: number[], b: number[]): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

function toPgVectorLiteral(vec: number[]): string {
  return `[${vec.map((v) => Number(v.toFixed(6))).join(",")}]`;
}

function parsePgVector(raw: unknown): number[] | null {
  if (Array.isArray(raw)) {
    return raw.map(Number);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim().replace(/^\[|\]$/g, "");
    if (!trimmed) return null;
    return trimmed.split(",").map((v) => Number.parseFloat(v));
  }
  return null;
}

interface WeightedPoint {
  steamAppId: number;
  title: string;
  genres: string[];
  categories: string[];
  weight: number;
  vector: number[];
}

/**
 * 重み付き K-Means (決定論的 k-means++ 風初期化) で好みの島クラスタ重心を算出する
 */
function computeWeightedKMeansCentroids(
  points: WeightedPoint[],
  targetK?: number
): number[][] {
  if (points.length === 0) return [];
  const k = Math.min(
    points.length,
    targetK ?? (points.length >= 16 ? 4 : points.length >= 6 ? 3 : points.length >= 3 ? 2 : 1)
  );

  // 重み降順で最初の重心を決定論的に選択
  const sorted = [...points].sort((a, b) => b.weight - a.weight);
  const centroids: number[][] = [l2Normalize([...sorted[0].vector])];

  // 残りの初期重心を既存重心から最も遠い点から選択
  while (centroids.length < k) {
    let bestIdx = 0;
    let lowestMaxSim = Infinity;
    for (let i = 0; i < sorted.length; i++) {
      let maxSim = -Infinity;
      for (const c of centroids) {
        const sim = dotProduct(sorted[i].vector, c);
        if (sim > maxSim) maxSim = sim;
      }
      if (maxSim < lowestMaxSim) {
        lowestMaxSim = maxSim;
        bestIdx = i;
      }
    }
    centroids.push(l2Normalize([...sorted[bestIdx].vector]));
  }

  const dim = points[0].vector.length;
  const assignments = new Array<number>(points.length).fill(0);

  for (let iter = 0; iter < 15; iter++) {
    let changed = false;

    for (let i = 0; i < points.length; i++) {
      let bestC = 0;
      let bestSim = -Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const sim = dotProduct(points[i].vector, centroids[c]);
        if (sim > bestSim) {
          bestSim = sim;
          bestC = c;
        }
      }
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }

    const sums = Array.from({ length: centroids.length }, () =>
      new Array<number>(dim).fill(0)
    );
    const weightSums = new Array<number>(centroids.length).fill(0);

    for (let i = 0; i < points.length; i++) {
      const c = assignments[i];
      const w = points[i].weight;
      weightSums[c] += w;
      for (let d = 0; d < dim; d++) {
        sums[c][d] += points[i].vector[d] * w;
      }
    }

    for (let c = 0; c < centroids.length; c++) {
      if (weightSums[c] > 0) {
        centroids[c] = l2Normalize(sums[c]);
      }
    }

    if (!changed && iter > 0) break;
  }

  return centroids;
}

/**
 * 未ベクトル化の KNSM 登録ゲームを Gemini Embedding でベクトル化する
 */
export async function ensureGameEmbeddings(): Promise<number> {
  const db = getDb();

  // 1. candidate_games に既にベクトルがあるゲームは API 消費ゼロでコピー
  await db.execute(sql`
    UPDATE games g
    SET embedding = c.embedding
    FROM candidate_games c
    WHERE g.steam_app_id = c.steam_app_id
      AND g.embedding IS NULL
      AND c.embedding IS NOT NULL
  `);

  const pending = await db
    .select({
      id: games.id,
      steamAppId: games.steamAppId,
      title: games.title,
      genres: games.genres,
      categories: games.categories,
    })
    .from(games)
    .where(isNull(games.embedding));

  if (pending.length === 0) return 0;

  const appIds = pending.map((g) => g.steamAppId);
  const [browseItems, tagMap] = await Promise.all([
    fetchSteamBrowseItems(appIds, 50).catch(() => []),
    fetchJapaneseTagMap().catch(() => new Map<number, string>()),
  ]);

  const browseById = new Map<number, (typeof browseItems)[number]>();
  for (const item of browseItems) {
    if (item.appid) browseById.set(item.appid, item);
  }

  const texts = pending.map((g) => {
    const info = browseById.get(g.steamAppId);
    const tags = (info?.tags ?? [])
      .map((t) => (t.tagid ? tagMap.get(t.tagid) : undefined))
      .filter((v): v is string => Boolean(v));
    return buildGameEmbeddingText({
      title: g.title,
      genres: g.genres,
      categories: g.categories,
      tags,
      shortDescription: info?.basic_info?.short_description ?? "",
    });
  });

  let embeddedCount = 0;
  try {
    const vectors = await embedTexts(texts);
    for (let i = 0; i < pending.length; i++) {
      await db
        .update(games)
        .set({ embedding: vectors[i] })
        .where(eq(games.id, pending[i].id));
      embeddedCount++;
    }
  } catch (err) {
    console.warn(
      "[ensureGameEmbeddings] Partial/skipped due to Gemini quota:",
      err instanceof Error ? err.message : err
    );
  }

  return embeddedCount;
}

function truncateTitle(title: string, maxLen = 18): string {
  const clean = title.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function buildRuleBasedReason(input: {
  sourceTitle: string | null;
  sourceGenres: string[];
  candidateGenres: string[];
  candidateTags: string[];
}): string {
  const sourceGenreSet = new Set(input.sourceGenres);
  const shared = input.candidateGenres
    .concat(input.candidateTags)
    .filter((tag) => sourceGenreSet.has(tag));

  const genericTags = Array.from(
    new Set(
      (shared.length > 0 ? shared : input.candidateTags.length > 0 ? input.candidateTags : input.candidateGenres)
        .filter((t) => !["マルチプレイヤー", "オンライン協力プレイ", "協力プレイ", "インディー"].includes(t))
    )
  );

  const featureText =
    genericTags.length >= 2
      ? `${genericTags[0]}×${genericTags[1]}`
      : genericTags[0] || "協力プレイ";

  if (input.sourceTitle) {
    const shortTitle = truncateTitle(input.sourceTitle, 16);
    const candidate = `『${shortTitle}』に近い${featureText}系`;
    if (candidate.length <= 42) return candidate;
    return `『${truncateTitle(input.sourceTitle, 12)}』に近い協力作`;
  }

  return `KNSMの好みに近い${featureText}協力作`;
}

interface CandidateRowWithVec {
  steamAppId: number;
  title: string;
  headerImage: string;
  shortDescription: string;
  genres: string[];
  categories: string[];
  tags: string[];
  reviewScorePercent: number | null;
  reviewCount: number | null;
  releaseTimestamp: number | null;
  releaseDateText: string;
  isFree: boolean;
  priceInitial: number | null;
  priceFinal: number | null;
  discountPercent: number;
  embedding: unknown;
}

/**
 * クラスタリング＋pgvector コサイン類似度でおすすめ上位60件を再計算しキャッシュ保存する
 */
export async function refreshRecommendations(): Promise<RecommendationItem[]> {
  await ensureGameEmbeddings();

  const db = getDb();
  const allGames = await db
    .select({
      id: games.id,
      steamAppId: games.steamAppId,
      title: games.title,
      status: games.status,
      isFavorite: games.isFavorite,
      genres: games.genres,
      categories: games.categories,
      embedding: games.embedding,
      sentimentScore: games.sentimentScore,
    })
    .from(games);

  const positivePoints: WeightedPoint[] = [];

  for (const g of allGames) {
    const vec = parsePgVector(g.embedding);
    if (!vec || vec.length === 0) continue;
    const normVec = l2Normalize(vec);

    let weight = 1.0;
    if (g.status === "wishlist") {
      weight = g.isFavorite ? 1.8 : 1.0;
    } else {
      weight = g.isFavorite ? 2.0 : 1.0;
    }

    positivePoints.push({
      steamAppId: g.steamAppId,
      title: g.title,
      genres: g.genres ?? [],
      categories: g.categories ?? [],
      weight,
      vector: normVec,
    });
  }

  if (positivePoints.length === 0) {
    await db.delete(recommendationCache);
    return [];
  }

  const centroids = computeWeightedKMeansCentroids(positivePoints);

  // 各クラスタ重心に近い未登録・未非表示の候補ゲームを pgvector で取得
  const candidateMap = new Map<number, CandidateRowWithVec>();

  for (const centroid of centroids) {
    const vecStr = toPgVectorLiteral(centroid);
    const rowsResult = await db.execute(sql`
      SELECT
        c.steam_app_id AS "steamAppId",
        c.title,
        c.header_image AS "headerImage",
        c.short_description AS "shortDescription",
        c.genres,
        c.categories,
        c.tags,
        c.review_score_percent AS "reviewScorePercent",
        c.review_count AS "reviewCount",
        c.release_timestamp AS "releaseTimestamp",
        c.release_date_text AS "releaseDateText",
        c.is_free AS "isFree",
        c.price_initial AS "priceInitial",
        c.price_final AS "priceFinal",
        c.discount_percent AS "discountPercent",
        c.embedding::text AS "embedding"
      FROM candidate_games c
      WHERE c.embedding IS NOT NULL
        AND c.steam_app_id NOT IN (SELECT steam_app_id FROM games)
        AND c.steam_app_id NOT IN (SELECT steam_app_id FROM dismissed_recommendations)
      ORDER BY c.embedding <=> ${vecStr}::vector
      LIMIT 65
    `);

    const rows = rowsResult.rows as unknown as CandidateRowWithVec[];
    for (const row of rows) {
      if (!candidateMap.has(row.steamAppId)) {
        candidateMap.set(row.steamAppId, row);
      }
    }
  }

  const scoredCandidates: Array<{
    row: CandidateRowWithVec;
    rawScore: number;
    matchedSourceTitle: string | null;
    matchedSourceGenres: string[];
  }> = [];

  for (const row of candidateMap.values()) {
    const vec = parsePgVector(row.embedding);
    if (!vec) continue;
    const normVec = l2Normalize(vec);

    // 最寄りの好みクラスタとのコサイン類似度
    let maxClusterSim = -1;
    for (const centroid of centroids) {
      const sim = dotProduct(normVec, centroid);
      if (sim > maxClusterSim) maxClusterSim = sim;
    }

    // 最も近かったKNSM登録ゲームを特定（おすすめ理由生成用）
    let bestSource: WeightedPoint | null = null;
    let bestSourceSim = -1;
    for (const pt of positivePoints) {
      // お気に入り登録ゲームを少し優先しつつ類似度比較
      const sim = dotProduct(normVec, pt.vector) * (pt.weight > 1.5 ? 1.04 : 1.0);
      if (sim > bestSourceSim) {
        bestSourceSim = sim;
        bestSource = pt;
      }
    }

    // Steam好評率による微補正 (70%〜100% -> 最大 +0.04)
    const reviewPct = row.reviewScorePercent ?? 80;
    const reviewBonus = Math.max(0, (reviewPct - 70) / 30) * 0.04;

    const rawScore = maxClusterSim + reviewBonus;
    scoredCandidates.push({
      row,
      rawScore,
      matchedSourceTitle: bestSource?.title ?? null,
      matchedSourceGenres: bestSource?.genres ?? [],
    });
  }

  scoredCandidates.sort((a, b) => b.rawScore - a.rawScore);
  const topCandidates = scoredCandidates.slice(0, MAX_CACHE_ITEMS);

  if (topCandidates.length === 0) {
    await db.delete(recommendationCache);
    return [];
  }

  const maxRaw = topCandidates[0].rawScore;
  const minRaw = topCandidates[topCandidates.length - 1].rawScore;
  const span = Math.max(0.001, maxRaw - minRaw);
  const now = new Date();

  const cacheRows = topCandidates.map((item, idx) => {
    // 62%〜98% の直感的なおすすめ度に正規化
    const normalized = (item.rawScore - minRaw) / span;
    const matchScore = Math.max(
      60,
      Math.min(98, Math.round(62 + normalized * 35 - (idx > 0 ? 0 : 0)))
    );

    const genres = Array.isArray(item.row.genres) ? item.row.genres : [];
    const tags = Array.isArray(item.row.tags) ? item.row.tags : [];
    const reason = buildRuleBasedReason({
      sourceTitle: item.matchedSourceTitle,
      sourceGenres: item.matchedSourceGenres,
      candidateGenres: genres,
      candidateTags: tags,
    });

    return {
      steamAppId: item.row.steamAppId,
      matchScore,
      reason,
      matchedSourceTitle: item.matchedSourceTitle,
      updatedAt: now,
    };
  });

  await db.delete(recommendationCache);
  await db.insert(recommendationCache).values(cacheRows);

  return topCandidates.map((item, idx) => ({
    steamAppId: item.row.steamAppId,
    title: item.row.title,
    headerImage: item.row.headerImage,
    storeUrl: `https://store.steampowered.com/app/${item.row.steamAppId}/`,
    shortDescription: item.row.shortDescription ?? "",
    genres: Array.isArray(item.row.genres) ? item.row.genres : [],
    categories: Array.isArray(item.row.categories) ? item.row.categories : [],
    tags: Array.isArray(item.row.tags) ? item.row.tags : [],
    reviewScorePercent: item.row.reviewScorePercent,
    reviewCount: item.row.reviewCount,
    releaseTimestamp: item.row.releaseTimestamp,
    releaseDateText: item.row.releaseDateText ?? "",
    isFree: Boolean(item.row.isFree),
    priceInitial: item.row.priceInitial,
    priceFinal: item.row.priceFinal,
    discountPercent: item.row.discountPercent ?? 0,
    matchScore: cacheRows[idx].matchScore,
    reason: cacheRows[idx].reason,
    matchedSourceTitle: cacheRows[idx].matchedSourceTitle,
    updatedAt: now.toISOString(),
  }));
}

/**
 * キャッシュ済みのおすすめ一覧を取得（既登録・非表示は除外、空なら自動計算）
 */
export async function getCachedRecommendations(): Promise<RecommendationItem[]> {
  const db = getDb();
  const result = await db.execute(sql`
    SELECT
      r.steam_app_id AS "steamAppId",
      c.title,
      c.header_image AS "headerImage",
      c.short_description AS "shortDescription",
      c.genres,
      c.categories,
      c.tags,
      c.review_score_percent AS "reviewScorePercent",
      c.review_count AS "reviewCount",
      c.release_timestamp AS "releaseTimestamp",
      c.release_date_text AS "releaseDateText",
      c.is_free AS "isFree",
      c.price_initial AS "priceInitial",
      c.price_final AS "priceFinal",
      c.discount_percent AS "discountPercent",
      r.match_score AS "matchScore",
      r.reason,
      r.matched_source_title AS "matchedSourceTitle",
      r.updated_at AS "updatedAt"
    FROM recommendation_cache r
    INNER JOIN candidate_games c ON c.steam_app_id = r.steam_app_id
    WHERE r.steam_app_id NOT IN (SELECT steam_app_id FROM games)
      AND r.steam_app_id NOT IN (SELECT steam_app_id FROM dismissed_recommendations)
    ORDER BY r.match_score DESC, c.review_count DESC NULLS LAST
  `);

  if (result.rows.length === 0) {
    // キャッシュが空かつ candidate_games にデータがあれば自動生成
    const [{ cnt }] = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(candidateGames);
    if (cnt > 0) {
      return await refreshRecommendations();
    }
    return [];
  }

  return result.rows.map((r) => {
    const row = r as Record<string, unknown>;
    const steamAppId = Number(row.steamAppId);
    const updatedRaw = row.updatedAt;
    const updatedAt =
      updatedRaw instanceof Date
        ? updatedRaw.toISOString()
        : typeof updatedRaw === "string"
        ? updatedRaw
        : new Date().toISOString();

    return {
      steamAppId,
      title: String(row.title ?? ""),
      headerImage: String(row.headerImage ?? ""),
      storeUrl: `https://store.steampowered.com/app/${steamAppId}/`,
      shortDescription: String(row.shortDescription ?? ""),
      genres: Array.isArray(row.genres) ? (row.genres as string[]) : [],
      categories: Array.isArray(row.categories) ? (row.categories as string[]) : [],
      tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
      reviewScorePercent:
        typeof row.reviewScorePercent === "number" ? row.reviewScorePercent : null,
      reviewCount: typeof row.reviewCount === "number" ? row.reviewCount : null,
      releaseTimestamp:
        typeof row.releaseTimestamp === "number" ? row.releaseTimestamp : null,
      releaseDateText: String(row.releaseDateText ?? ""),
      isFree: Boolean(row.isFree),
      priceInitial: typeof row.priceInitial === "number" ? row.priceInitial : null,
      priceFinal: typeof row.priceFinal === "number" ? row.priceFinal : null,
      discountPercent:
        typeof row.discountPercent === "number" ? row.discountPercent : 0,
      matchScore: Number(row.matchScore ?? 70),
      reason: String(row.reason ?? ""),
      matchedSourceTitle:
        typeof row.matchedSourceTitle === "string" ? row.matchedSourceTitle : null,
      updatedAt,
    };
  });
}
