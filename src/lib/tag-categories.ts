import type { GameItem } from "@/types/game";

export type TagCategoryId =
  | "roguelike"
  | "horror"
  | "fps_shooter"
  | "party"
  | "survival_craft"
  | "action_hackslash"
  | "puzzle_strategy"
  | "cozy"
  | "openworld";

export interface TagCategoryDefinition {
  id: TagCategoryId;
  label: string;
  keywords: readonly string[];
}

export const TAG_CATEGORIES: readonly TagCategoryDefinition[] = [
  {
    id: "roguelike",
    label: "ローグライク",
    keywords: [
      "ローグライク",
      "ローグライト",
      "アクションローグライク",
      "デッキ構築型ローグライク",
      "ダンジョンクローラー",
      "ローグヴァニア",
    ],
  },
  {
    id: "horror",
    label: "ホラー",
    keywords: [
      "ホラー",
      "サイコロジカルホラー",
      "サバイバルホラー",
      "ゾンビ",
      "オカルト",
      "ダーク",
      "不気味",
      "スリラー",
    ],
  },
  {
    id: "fps_shooter",
    label: "FPS・シューター",
    keywords: [
      "FPS",
      "ファーストパーソン",
      "シューティング",
      "TPS",
      "ヒーローシューター",
      "ルーターシューター",
      "弾幕シューティング",
      "シューター",
    ],
  },
  {
    id: "party",
    label: "パーティー・ワイワイ",
    keywords: [
      "パーティーゲーム",
      "パーティーベース",
      "おもしろ",
      "コメディ",
      "物理演算",
      "ローカルマルチプレイヤー",
      "ミニゲーム",
      "カオス",
      "ジョーク",
    ],
  },
  {
    id: "survival_craft",
    label: "サバイバル・クラフト",
    keywords: [
      "サバイバル",
      "クラフト",
      "オープンワールドサバイバルクラフト",
      "拠点建設",
      "建築",
      "採掘",
      "資源管理",
      "サンドボックス",
    ],
  },
  {
    id: "action_hackslash",
    label: "アクション・ハクスラ",
    keywords: [
      "ハックアンドスラッシュ",
      "アクションRPG",
      "ソウルライク",
      "格闘",
      "ビートエムアップ",
      "ボスラッシュ",
      "パルクール",
      "ハクスラ",
    ],
  },
  {
    id: "puzzle_strategy",
    label: "パズル・頭脳・戦略",
    keywords: [
      "パズル",
      "脱出ゲーム",
      "ストラテジー",
      "戦略",
      "ターン制",
      "ボードゲーム",
      "カードゲーム",
      "推理",
      "ミステリー",
      "タワーディフェンス",
      "デッキ構築",
    ],
  },
  {
    id: "cozy",
    label: "ほのぼの・まったり",
    keywords: [
      "ほのぼの",
      "リラックス",
      "農業シミュレーション",
      "釣り",
      "生活シミュレーション",
      "かわいい",
      "のんびり",
      "シミュレーション",
      "癒し",
    ],
  },
  {
    id: "openworld",
    label: "オープンワールド・探索",
    keywords: [
      "オープンワールド",
      "探索",
      "アドベンチャー",
      "メトロイドヴァニア",
      "海洋",
      "宇宙",
    ],
  },
] as const;

const MAX_USER_TAGS = 20;

const NORMALIZED_KEYWORDS_BY_CATEGORY: Record<TagCategoryId, readonly string[]> =
  TAG_CATEGORIES.reduce(
    (acc, category) => {
      acc[category.id] = category.keywords
        .map((kw) => kw.trim().toLowerCase())
        .filter((kw) => kw.length > 0);
      return acc;
    },
    {} as Record<TagCategoryId, readonly string[]>
  );

function extractNormalizedTerms(
  game: Pick<GameItem, "userTags" | "genres">
): string[] {
  const userTags = (game.userTags ?? []).slice(0, MAX_USER_TAGS);
  const genres = game.genres ?? [];
  return [...userTags, ...genres]
    .map((term) => term.trim().toLowerCase())
    .filter((term) => term.length > 0);
}

function matchesNormalizedTerms(
  terms: readonly string[],
  categoryId: TagCategoryId
): boolean {
  if (terms.length === 0) return false;
  const keywords = NORMALIZED_KEYWORDS_BY_CATEGORY[categoryId];
  if (!keywords || keywords.length === 0) return false;

  return terms.some((term) =>
    keywords.some((kw) => term === kw || term.includes(kw))
  );
}

/**
 * 指定されたゲームが特定のタグカテゴリに一致するか判定する。
 */
export function matchesTagCategory(
  game: Pick<GameItem, "userTags" | "genres">,
  categoryId: TagCategoryId
): boolean {
  const terms = extractNormalizedTerms(game);
  return matchesNormalizedTerms(terms, categoryId);
}

/**
 * 選択中のタグカテゴリ群のいずれかにゲームが一致するか判定する（未選択時は常に true）。
 */
export function matchesSelectedTagCategories(
  game: Pick<GameItem, "userTags" | "genres">,
  selectedIds: TagCategoryId[]
): boolean {
  if (selectedIds.length === 0) return true;
  const terms = extractNormalizedTerms(game);
  return selectedIds.some((categoryId) =>
    matchesNormalizedTerms(terms, categoryId)
  );
}

/**
 * ゲーム配列に対して各タグカテゴリの該当件数を集計する。
 */
export function countGamesByTagCategory(
  games: Array<Pick<GameItem, "userTags" | "genres">>
): Record<TagCategoryId, number> {
  const counts: Record<TagCategoryId, number> = {
    roguelike: 0,
    horror: 0,
    fps_shooter: 0,
    party: 0,
    survival_craft: 0,
    action_hackslash: 0,
    puzzle_strategy: 0,
    cozy: 0,
    openworld: 0,
  };

  for (const game of games) {
    const terms = extractNormalizedTerms(game);
    if (terms.length === 0) continue;

    for (const category of TAG_CATEGORIES) {
      if (matchesNormalizedTerms(terms, category.id)) {
        counts[category.id] += 1;
      }
    }
  }

  return counts;
}
