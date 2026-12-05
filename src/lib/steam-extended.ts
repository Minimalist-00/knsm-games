const STEAM_HEADERS = {
  "Accept-Language": "ja,en;q=0.5",
  "User-Agent": "KNSM-NextPlay/1.0",
};

const TAG_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24時間
const MAX_USER_TAGS = 20;
const BATCH_SIZE = 50;

let cachedTagMap: Map<number, string> | null = null;
let cachedTagMapFetchedAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

/**
 * Steam の日本語人気タグ一覧 (tagid -> 日本語名) を取得し、24時間メモリキャッシュする。
 */
export async function getJapaneseTagMap(): Promise<Map<number, string>> {
  const now = Date.now();
  if (cachedTagMap && now - cachedTagMapFetchedAt < TAG_CACHE_TTL_MS) {
    return cachedTagMap;
  }

  try {
    const res = await fetch(
      "https://store.steampowered.com/tagdata/populartags/japanese",
      {
        headers: STEAM_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }
    );

    if (!res.ok) {
      throw new Error(`Steam populartags API failed with status ${res.status}`);
    }

    const list = (await res.json()) as Array<{ tagid?: number; name?: string }>;
    const map = new Map<number, string>();

    if (Array.isArray(list)) {
      for (const item of list) {
        if (typeof item.tagid === "number" && typeof item.name === "string") {
          const trimmed = item.name.trim();
          if (trimmed.length > 0) {
            map.set(item.tagid, trimmed);
          }
        }
      }
    }

    if (map.size > 0) {
      cachedTagMap = map;
      cachedTagMapFetchedAt = now;
      return map;
    }

    return cachedTagMap ?? map;
  } catch (err) {
    console.warn("[getJapaneseTagMap] failed:", err);
    return cachedTagMap ?? new Map<number, string>();
  }
}

interface RawBrowseTagItem {
  tagid?: number;
  weight?: number;
}

interface RawBrowseStoreItem {
  appid?: number;
  success?: boolean;
  tagids?: number[];
  tags?: RawBrowseTagItem[];
}

interface RawBrowseResponse {
  response?: {
    store_items?: RawBrowseStoreItem[];
  };
}

/**
 * IStoreBrowseService/GetItems/v1 を50件ずつのバッチで呼び出し、
 * AppID ごとの日本語ユーザータグ配列（重複除去・最大20件）を返す。
 */
export async function fetchSteamUserTagsBatch(
  appIds: number[]
): Promise<Map<number, string[]>> {
  const result = new Map<number, string[]>();
  const uniqueAppIds = Array.from(
    new Set(appIds.filter((id) => Number.isInteger(id) && id > 0))
  );

  if (uniqueAppIds.length === 0) {
    return result;
  }

  const tagMap = await getJapaneseTagMap();

  for (let i = 0; i < uniqueAppIds.length; i += BATCH_SIZE) {
    const chunk = uniqueAppIds.slice(i, i + BATCH_SIZE);
    const payload = {
      ids: chunk.map((appid) => ({ appid })),
      context: { language: "japanese", country_code: "JP", steam_realm: 1 },
      data_request: { include_tag_count: MAX_USER_TAGS },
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

        const json = (await res.json()) as RawBrowseResponse;
        const items = json.response?.store_items ?? [];

        for (const item of items) {
          if (typeof item.appid !== "number") continue;

          // tags: [{ tagid, weight }] と tagids: number[] の両方に対応
          const rawTagIds: number[] = [];
          if (Array.isArray(item.tags)) {
            for (const tag of item.tags) {
              if (typeof tag?.tagid === "number") {
                rawTagIds.push(tag.tagid);
              }
            }
          }
          if (rawTagIds.length === 0 && Array.isArray(item.tagids)) {
            for (const tagId of item.tagids) {
              if (typeof tagId === "number") {
                rawTagIds.push(tagId);
              }
            }
          }

          const resolved: string[] = [];
          const seen = new Set<string>();
          for (const tagId of rawTagIds) {
            const name = tagMap.get(tagId);
            if (!name || seen.has(name)) continue;
            seen.add(name);
            resolved.push(name);
            if (resolved.length >= MAX_USER_TAGS) break;
          }

          result.set(item.appid, resolved);
        }

        break;
      } catch (err) {
        if (attempt < 2) {
          await sleep(800 * (attempt + 1));
        } else {
          console.warn("[fetchSteamUserTagsBatch] batch failed:", err);
        }
      }
    }

    if (i + BATCH_SIZE < uniqueAppIds.length) {
      await sleep(150);
    }
  }

  return result;
}

/**
 * 単一ゲームの日本語ユーザータグを取得する。
 * バッチAPIで取得できない場合はストアページ HTML からフォールバック抽出する。
 */
export async function fetchSteamUserTags(appId: number): Promise<string[]> {
  if (!Number.isInteger(appId) || appId <= 0) return [];

  try {
    const batchMap = await fetchSteamUserTagsBatch([appId]);
    const fromBatch = batchMap.get(appId);
    if (fromBatch && fromBatch.length > 0) {
      return fromBatch;
    }
  } catch (err) {
    console.warn(`[fetchSteamUserTags] batch fallback for ${appId}:`, err);
  }

  // フォールバック: ストアページ HTML から class="app_tag" を抽出
  try {
    const url = `https://store.steampowered.com/app/${appId}/?l=japanese`;
    const res = await fetch(url, {
      headers: STEAM_HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return [];
    }

    const html = await res.text();
    const regex = /<a[^>]*class="[^"]*\bapp_tag\b[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
    const tags: string[] = [];
    const seen = new Set<string>();

    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      const stripped = match[1].replace(/<[^>]+>/g, "");
      const cleaned = decodeHtmlEntities(stripped).trim();
      if (!cleaned || cleaned === "+" || seen.has(cleaned)) continue;
      seen.add(cleaned);
      tags.push(cleaned);
      if (tags.length >= MAX_USER_TAGS) break;
    }

    return tags;
  } catch (err) {
    console.warn(`[fetchSteamUserTags] HTML fallback failed for ${appId}:`, err);
    return [];
  }
}

export const REVIEW_SCORE_DESC_JA_MAP: Record<string, string> = {
  "Overwhelmingly Positive": "圧倒的に好評",
  "Very Positive": "非常に好評",
  "Mostly Positive": "やや好評",
  Positive: "好評",
  Mixed: "賛否両論",
  "Mostly Negative": "やや不評",
  Negative: "不評",
  "Very Negative": "非常に不評",
  "Overwhelmingly Negative": "圧倒的に不評",
};

export function mapReviewScoreDescToJa(raw?: string | null): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return REVIEW_SCORE_DESC_JA_MAP[trimmed] ?? null;
}

export interface SteamReviewSummaryResult {
  reviewSummary: string | null;
  reviewPercent: number | null;
  reviewCount: number | null;
  totalPositive?: number;
  reviewScoreDesc?: string;
}

interface RawGlobalUserReviewsResponse {
  response?: {
    query_summary?: {
      review_score_desc?: string;
      total_positive?: number;
      total_negative?: number;
      total_reviews?: number;
    };
  };
}

/**
 * Steam のグローバル（全言語・全購入元）レビューサマリーを取得する。
 * ※ 従来の store.steampowered.com/appreviews は 302 リダイレクトで廃止されたため、
 *   APIキー不要の公開エンドポイント IUserReviewsService/GetAppReviews/v1 を
 *   languages: ["all"], purchase_type: 1（全購入元）, num_per_page: 0 で呼び出す。
 */
export async function fetchSteamReviewSummary(
  appId: number
): Promise<SteamReviewSummaryResult> {
  if (!Number.isInteger(appId) || appId <= 0) {
    return {
      reviewSummary: null,
      reviewPercent: null,
      reviewCount: null,
      totalPositive: 0,
      reviewScoreDesc: "",
    };
  }

  const payload = {
    appid: appId,
    languages: ["all"],
    purchase_type: 1, // 1 = 全購入元 (all)
    num_per_page: 0,
  };

  const url = `https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/?input_json=${encodeURIComponent(
    JSON.stringify(payload)
  )}`;

  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      headers: STEAM_HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (res.ok) {
      const data = (await res.json()) as RawGlobalUserReviewsResponse;
      const summary = data.response?.query_summary;

      if (!summary) {
        return {
          reviewSummary: null,
          reviewPercent: null,
          reviewCount: null,
          totalPositive: 0,
          reviewScoreDesc: "",
        };
      }

      const rawDesc =
        typeof summary.review_score_desc === "string"
          ? summary.review_score_desc.trim()
          : "";
      const reviewSummary = mapReviewScoreDescToJa(rawDesc);

      const totalReviews =
        typeof summary.total_reviews === "number" && summary.total_reviews > 0
          ? summary.total_reviews
          : 0;
      const totalPositive =
        typeof summary.total_positive === "number" && summary.total_positive >= 0
          ? summary.total_positive
          : 0;

      if (totalReviews > 0) {
        return {
          reviewSummary,
          reviewPercent: Math.round((totalPositive / totalReviews) * 100),
          reviewCount: totalReviews,
          totalPositive,
          reviewScoreDesc: rawDesc,
        };
      }

      return {
        reviewSummary: null,
        reviewPercent: null,
        reviewCount: null,
        totalPositive: 0,
        reviewScoreDesc: rawDesc,
      };
    }

    lastStatus = res.status;
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await sleep(600 * (attempt + 1));
      continue;
    }
    break;
  }

  throw new Error(
    `Steam IUserReviewsService global reviews API failed with status ${lastStatus}`
  );
}
