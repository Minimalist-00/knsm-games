import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  candidateGames,
  dismissedRecommendations,
  games,
  recommendationCache,
} from "@/db/schema";
import type { RecommendationItem } from "@/types/game";
import {
  buildGameEmbeddingText,
  embedTexts,
  generateJsonWithFlash,
} from "./gemini";
import {
  fetchJapaneseTagMap,
  fetchSteamBrowseItems,
} from "./candidates-sync";
import {
  countGamesByTagCategory,
  matchesSelectedTagCategories,
  type TagCategoryId,
} from "./tag-categories";

const MAX_CACHE_ITEMS = 500;

export type DiscoverFilterParam = "all" | "recent" | "discount";

export interface PaginatedRecommendationsResult {
  recommendations: RecommendationItem[];
  totalCount: number;
  hasMore: boolean;
  nextOffset: number;
  categoryCounts: Record<TagCategoryId, number>;
  dismissedCount: number;
}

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

function computeWeightedCentroid(points: WeightedPoint[]): number[] | null {
  if (points.length === 0) return null;
  const dim = points[0].vector.length;
  const sum = new Array<number>(dim).fill(0);
  for (const pt of points) {
    for (let d = 0; d < dim; d++) {
      sum[d] += pt.vector[d] * pt.weight;
    }
  }
  return l2Normalize(sum);
}

/**
 * 「プレイ済み」ゲームのユーザーメモを Gemini 無料枠で一括解析し sentiment_score (-1.0〜+1.0) を保存する
 */
export async function analyzePlayedMemoSentiments(): Promise<number> {
  const db = getDb();
  const pending = await db
    .select({
      id: games.id,
      title: games.title,
      memo: games.memo,
      isFavorite: games.isFavorite,
    })
    .from(games)
    .where(
      and(
        eq(games.status, "played"),
        ne(games.memo, ""),
        isNull(games.sentimentScore)
      )
    );

  const targets = pending.filter((g) => g.memo.trim().length > 0);
  if (targets.length === 0) return 0;

  try {
    const prompt = `あなたは4人組ゲームグループ「KNSM」のゲーム感想アナリストです。
以下の「プレイ済み」ゲームのユーザーメモから、そのゲームに対する評価感情スコアを -1.0 〜 +1.0 の数値で判定してください。

判定基準:
- 「神ゲー」「激アツ」「良ゲー」「おもろかった」「爆笑した」「好きだった」など高評価: +0.5 〜 +1.0
- 「まぁまぁ」「普通」「悪くない」: +0.1 〜 +0.4
- 単なる身内ネタ、出来事メモ、事実メモ（例: 「寝落ち事件」「麻雀事件」「オフでやった」「緑色のステージ」）で好悪が不明なもの: 0.0
- 「刺さらなかった」「あまりやらなかった」「3時間しかしてない」などやや不評: -0.3 〜 -0.6
- 「クソゲー」「これはダメです」「圧倒的クソゲー」など明確な低評価: -0.8 〜 -1.0

対象ゲーム一覧 (JSON):
${JSON.stringify(
  targets.map((t) => ({
    id: t.id,
    title: t.title,
    isFavorite: t.isFavorite,
    memo: t.memo,
  }))
)}

以下のJSON形式のみで返答してください:
{"results":[{"id":数値,"score":数値}]}`;

    const res = await generateJsonWithFlash<{
      results?: Array<{ id?: number; score?: number }>;
    }>(prompt);

    const scoreMap = new Map<number, number>();
    for (const item of res.results ?? []) {
      if (
        typeof item.id === "number" &&
        typeof item.score === "number" &&
        Number.isFinite(item.score)
      ) {
        scoreMap.set(item.id, Math.max(-1, Math.min(1, item.score)));
      }
    }

    let updated = 0;
    for (const target of targets) {
      const score = scoreMap.get(target.id);
      if (score !== undefined) {
        await db
          .update(games)
          .set({ sentimentScore: score })
          .where(eq(games.id, target.id));
        updated++;
      }
    }
    return updated;
  } catch (err) {
    console.warn(
      "[analyzePlayedMemoSentiments] Skipped due to Gemini error:",
      err instanceof Error ? err.message : err
    );
    return 0;
  }
}

/**
 * 上位30件のみ Gemini で KNSM 向けの短い1行おすすめ理由（30〜40文字程度）にブラッシュアップする
 */
async function polishTopReasonsWithGemini(input: {
  items: Array<{
    steamAppId: number;
    title: string;
    genres: string[];
    tags: string[];
    shortDescription: string;
    matchedSourceTitle: string | null;
    fallbackReason: string;
  }>;
  likedGames: Array<{ title: string; memo: string }>;
  dislikedGames: Array<{ title: string; memo: string }>;
}): Promise<Map<number, string>> {
  const resultMap = new Map<number, string>();
  const targets = input.items.slice(0, 30);
  if (targets.length === 0) return resultMap;

  try {
    const prompt = `あなたは4人組Co-opゲームグループ「KNSM」専属のゲームソムリエです。
KNSMの過去の傾向を踏まえ、おすすめゲーム上位${targets.length}件それぞれについて、カードに表示する「短い1行のおすすめ理由」を日本語で作成してください。

制約:
- 各理由は**必ず22〜40文字以内**の自然な1文にする（体言止めや簡潔な表現を推奨）
- 「『〇〇』に近い〜」「『〇〇』好きにおすすめの〜」のように、KNSMの登録作や好みと繋げると分かりやすい
- 絵文字は使わない

KNSMが高評価しているプレイ済みゲームの例:
${JSON.stringify(input.likedGames.slice(0, 12))}

KNSMに刺さらなかった（避けたい傾向の）ゲームの例:
${JSON.stringify(input.dislikedGames.slice(0, 8))}

おすすめ対象ゲーム一覧:
${JSON.stringify(
  targets.map((t) => ({
    steamAppId: t.steamAppId,
    title: t.title,
    matchedSourceTitle: t.matchedSourceTitle,
    genres: t.genres.slice(0, 3),
    tags: t.tags.slice(0, 5),
    shortDescription: t.shortDescription.slice(0, 120),
  }))
)}

以下のJSON形式のみで返答してください:
{"reasons":[{"steamAppId":数値,"reason":"30〜40文字のおすすめ理由"}]}`;

    const res = await generateJsonWithFlash<{
      reasons?: Array<{ steamAppId?: number; reason?: string }>;
    }>(prompt);

    for (const r of res.reasons ?? []) {
      if (typeof r.steamAppId === "number" && typeof r.reason === "string") {
        const clean = r.reason.replace(/\s+/g, " ").trim();
        if (clean.length >= 8) {
          resultMap.set(
            r.steamAppId,
            clean.length > 44 ? `${clean.slice(0, 43)}…` : clean
          );
        }
      }
    }
  } catch (err) {
    console.warn(
      "[polishTopReasonsWithGemini] Fallback to rule-based reasons:",
      err instanceof Error ? err.message : err
    );
  }

  return resultMap;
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
 * クラスタリング＋pgvector コサイン類似度（＋Rocchio地雷回避＆Gemini理由ブラッシュアップ）でおすすめ上位60件を再計算しキャッシュ保存する
 */
export async function refreshRecommendations(): Promise<RecommendationItem[]> {
  await ensureGameEmbeddings();
  await analyzePlayedMemoSentiments();

  const db = getDb();
  const allGames = await db
    .select({
      id: games.id,
      steamAppId: games.steamAppId,
      title: games.title,
      status: games.status,
      memo: games.memo,
      isFavorite: games.isFavorite,
      genres: games.genres,
      categories: games.categories,
      embedding: games.embedding,
      sentimentScore: games.sentimentScore,
    })
    .from(games);

  const positivePoints: WeightedPoint[] = [];
  const negativePoints: WeightedPoint[] = [];
  const likedGamesForPrompt: Array<{ title: string; memo: string }> = [];
  const dislikedGamesForPrompt: Array<{ title: string; memo: string }> = [];

  for (const g of allGames) {
    const vec = parsePgVector(g.embedding);
    if (!vec || vec.length === 0) continue;
    const normVec = l2Normalize(vec);

    if (
      g.status === "played" &&
      g.sentimentScore !== null &&
      g.sentimentScore < -0.2
    ) {
      negativePoints.push({
        steamAppId: g.steamAppId,
        title: g.title,
        genres: g.genres ?? [],
        categories: g.categories ?? [],
        weight: Math.abs(g.sentimentScore),
        vector: normVec,
      });
      dislikedGamesForPrompt.push({ title: g.title, memo: g.memo });
      continue;
    }

    let weight = 1.0;
    if (g.status === "wishlist") {
      weight = g.isFavorite ? 1.8 : 1.0;
    } else {
      const baseWeight = g.isFavorite ? 2.0 : 1.0;
      if (g.sentimentScore !== null && g.sentimentScore > 0) {
        weight = baseWeight * (1 + 0.35 * g.sentimentScore);
      } else if (g.sentimentScore !== null && g.sentimentScore < 0) {
        weight = baseWeight * Math.max(0.5, 1 + 0.5 * g.sentimentScore);
      } else {
        weight = baseWeight;
      }

      if (g.isFavorite || (g.sentimentScore !== null && g.sentimentScore >= 0.4)) {
        likedGamesForPrompt.push({ title: g.title, memo: g.memo });
      }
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
  const negCentroid = computeWeightedCentroid(negativePoints);

  // 各クラスタ重心に近い未登録・未非表示の候補ゲームを pgvector で取得
  // NOTE: dismissed_recommendations の 'played'（もう遊んだ）と 'not_interested'（興味なし）は
  // どちらもおすすめ一覧からは除外するが、'played' は negativePoints（減点重心）には含めず中立扱いとする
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
      LIMIT 250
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

    // Rocchio 地雷回避減点: 地雷重心に近いほど減点
    const negSim = negCentroid ? Math.max(0, dotProduct(normVec, negCentroid)) : 0;
    const rawScore = maxClusterSim - 0.35 * negSim + reviewBonus;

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

  const baseItems = topCandidates.map((item) => {
    const normalized = (item.rawScore - minRaw) / span;
    const matchScore = Math.max(
      50,
      Math.min(98, Math.round(50 + normalized * 48))
    );
    const genres = Array.isArray(item.row.genres) ? item.row.genres : [];
    const tags = Array.isArray(item.row.tags) ? item.row.tags : [];
    const fallbackReason = buildRuleBasedReason({
      sourceTitle: item.matchedSourceTitle,
      sourceGenres: item.matchedSourceGenres,
      candidateGenres: genres,
      candidateTags: tags,
    });
    return {
      item,
      matchScore,
      genres,
      tags,
      fallbackReason,
    };
  });

  // Phase 2: 上位30件の理由を Gemini で KNSM 向けに自然化
  const polishedMap = await polishTopReasonsWithGemini({
    items: baseItems.map((b) => ({
      steamAppId: b.item.row.steamAppId,
      title: b.item.row.title,
      genres: b.genres,
      tags: b.tags,
      shortDescription: b.item.row.shortDescription ?? "",
      matchedSourceTitle: b.item.matchedSourceTitle,
      fallbackReason: b.fallbackReason,
    })),
    likedGames: likedGamesForPrompt,
    dislikedGames: dislikedGamesForPrompt,
  });

  const cacheRows = baseItems.map((b) => ({
    steamAppId: b.item.row.steamAppId,
    matchScore: b.matchScore,
    reason: polishedMap.get(b.item.row.steamAppId) ?? b.fallbackReason,
    matchedSourceTitle: b.item.matchedSourceTitle,
    updatedAt: now,
  }));

  await db.delete(recommendationCache);
  for (let i = 0; i < cacheRows.length; i += 100) {
    await db.insert(recommendationCache).values(cacheRows.slice(i, i + 100));
  }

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

function mapRowToRecommendationItem(r: unknown): RecommendationItem {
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
}

/**
 * キャッシュ済みのおすすめ一覧をページネーション＋SQLフィルターで取得する
 */
export async function getPaginatedRecommendations(options?: {
  offset?: number;
  limit?: number;
  filter?: DiscoverFilterParam;
  categories?: TagCategoryId[];
}): Promise<PaginatedRecommendationsResult> {
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));
  const limit = Math.max(1, Math.min(60, Math.floor(options?.limit ?? 24)));
  const filter: DiscoverFilterParam = options?.filter ?? "all";
  const categories = options?.categories ?? [];
  const db = getDb();

  const [{ dismissedCount }] = await db
    .select({ dismissedCount: sql<number>`count(*)::int` })
    .from(dismissedRecommendations);

  // キャッシュが完全に空のときだけ自動計算を実行
  const [{ cacheCount }] = await db
    .select({ cacheCount: sql<number>`count(*)::int` })
    .from(recommendationCache);

  if (cacheCount === 0) {
    const [{ candidateCount }] = await db
      .select({ candidateCount: sql<number>`count(*)::int` })
      .from(candidateGames);
    if (candidateCount > 0) {
      await refreshRecommendations();
    } else {
      return {
        recommendations: [],
        totalCount: 0,
        hasMore: false,
        nextOffset: 0,
        categoryCounts: countGamesByTagCategory([]),
        dismissedCount,
      };
    }
  }

  const oneYearAgoSec = Math.floor(Date.now() / 1000) - 365 * 24 * 60 * 60;
  const filterCondition =
    filter === "recent"
      ? sql`AND c.release_timestamp IS NOT NULL AND c.release_timestamp >= ${oneYearAgoSec}`
      : filter === "discount"
      ? sql`AND c.is_free = false AND c.discount_percent > 0`
      : sql``;

  const rowsResult = await db.execute(sql`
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
      ${filterCondition}
    ORDER BY r.match_score DESC, c.review_count DESC NULLS LAST, r.steam_app_id ASC
  `);

  const allFiltered = rowsResult.rows.map(mapRowToRecommendationItem);
  const categoryCounts = countGamesByTagCategory(allFiltered);
  const matched =
    categories.length > 0
      ? allFiltered.filter((item) =>
          matchesSelectedTagCategories(item, categories)
        )
      : allFiltered;

  const totalCount = matched.length;
  if (totalCount === 0 || offset >= totalCount) {
    return {
      recommendations: [],
      totalCount,
      hasMore: false,
      nextOffset: offset,
      categoryCounts,
      dismissedCount,
    };
  }

  const recommendations = matched.slice(offset, offset + limit);
  const nextOffset = offset + recommendations.length;
  const hasMore = nextOffset < totalCount;

  return {
    recommendations,
    totalCount,
    hasMore,
    nextOffset,
    categoryCounts,
    dismissedCount,
  };
}

/**
 * キャッシュ済みのおすすめ一覧を取得（互換用）
 */
export async function getCachedRecommendations(): Promise<RecommendationItem[]> {
  const res = await getPaginatedRecommendations({
    offset: 0,
    limit: MAX_CACHE_ITEMS,
    filter: "all",
  });
  return res.recommendations;
}
