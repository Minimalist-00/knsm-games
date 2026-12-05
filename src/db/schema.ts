import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  jsonb,
  timestamp,
  real,
  vector,
  index,
  unique,
} from "drizzle-orm/pg-core";

export type GameStatus = "wishlist" | "played";
export type GameTier = "GOD" | "S" | "A" | "B" | "C";

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  steamAppId: integer("steam_app_id").notNull().unique(),
  title: text("title").notNull(),
  headerImage: text("header_image").notNull(),
  storeUrl: text("store_url").notNull(),
  status: text("status").$type<GameStatus>().notNull().default("wishlist"),
  memo: text("memo").notNull().default(""),
  memberMemos: jsonb("member_memos")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  playerCount: text("player_count").notNull().default(""),
  maxPlayers: integer("max_players"),
  memberIds: jsonb("member_ids")
    .$type<string[]>()
    .notNull()
    .default(["member_1", "member_2", "member_3", "member_4"]),
  votedMemberIds: jsonb("voted_member_ids")
    .$type<string[]>()
    .notNull()
    .default([]),
  isFavorite: boolean("is_favorite").notNull().default(false),
  genres: jsonb("genres").$type<string[]>().notNull().default([]),
  categories: jsonb("categories").$type<string[]>().notNull().default([]),
  isFree: boolean("is_free").notNull().default(false),
  priceInitial: integer("price_initial"),
  priceFinal: integer("price_final"),
  discountPercent: integer("discount_percent").notNull().default(0),
  comingSoon: boolean("coming_soon").notNull().default(false),
  releaseDateText: text("release_date_text").notNull().default("None"),
  supportsWindows: boolean("supports_windows").notNull().default(true),
  supportsMac: boolean("supports_mac").notNull().default(false),
  userTags: jsonb("user_tags").$type<string[]>().notNull().default([]),
  reviewSummary: text("review_summary"),
  reviewPercent: integer("review_percent"),
  reviewCount: integer("review_count"),
  tier: text("tier").$type<GameTier | null>().default(null),
  tierOrder: integer("tier_order").notNull().default(0),
  embedding: vector("embedding", { dimensions: 768 }),
  sentimentScore: real("sentiment_score"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  priceUpdatedAt: timestamp("price_updated_at").notNull().defaultNow(),
});

export type Game = typeof games.$inferSelect;
export type NewGame = typeof games.$inferInsert;

/**
 * APIレスポンス用: 巨大な embedding ベクトルを除いた公開カラム定義
 */
export const gamePublicColumns = {
  id: games.id,
  steamAppId: games.steamAppId,
  title: games.title,
  headerImage: games.headerImage,
  storeUrl: games.storeUrl,
  status: games.status,
  memo: games.memo,
  memberMemos: games.memberMemos,
  playerCount: games.playerCount,
  maxPlayers: games.maxPlayers,
  memberIds: games.memberIds,
  votedMemberIds: games.votedMemberIds,
  isFavorite: games.isFavorite,
  genres: games.genres,
  categories: games.categories,
  isFree: games.isFree,
  priceInitial: games.priceInitial,
  priceFinal: games.priceFinal,
  discountPercent: games.discountPercent,
  comingSoon: games.comingSoon,
  releaseDateText: games.releaseDateText,
  supportsWindows: games.supportsWindows,
  supportsMac: games.supportsMac,
  userTags: games.userTags,
  reviewSummary: games.reviewSummary,
  reviewPercent: games.reviewPercent,
  reviewCount: games.reviewCount,
  tier: games.tier,
  tierOrder: games.tierOrder,
  sentimentScore: games.sentimentScore,
  createdAt: games.createdAt,
  updatedAt: games.updatedAt,
  priceUpdatedAt: games.priceUpdatedAt,
};

export const candidateGames = pgTable(
  "candidate_games",
  {
    steamAppId: integer("steam_app_id").primaryKey(),
    title: text("title").notNull(),
    headerImage: text("header_image").notNull(),
    shortDescription: text("short_description").notNull().default(""),
    genres: jsonb("genres").$type<string[]>().notNull().default([]),
    categories: jsonb("categories").$type<string[]>().notNull().default([]),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    reviewScorePercent: integer("review_score_percent"),
    reviewCount: integer("review_count"),
    releaseTimestamp: integer("release_timestamp"),
    releaseDateText: text("release_date_text").notNull().default(""),
    isFree: boolean("is_free").notNull().default(false),
    priceInitial: integer("price_initial"),
    priceFinal: integer("price_final"),
    discountPercent: integer("discount_percent").notNull().default(0),
    embedding: vector("embedding", { dimensions: 768 }),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("candidate_games_embedding_hnsw_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    ),
  ]
);

export type CandidateGame = typeof candidateGames.$inferSelect;
export type NewCandidateGame = typeof candidateGames.$inferInsert;

export type DismissReason = "played" | "not_interested";

export const dismissedRecommendations = pgTable("dismissed_recommendations", {
  steamAppId: integer("steam_app_id").primaryKey(),
  reason: text("reason")
    .$type<DismissReason>()
    .notNull()
    .default("not_interested"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const recommendationCache = pgTable("recommendation_cache", {
  steamAppId: integer("steam_app_id").primaryKey(),
  matchScore: integer("match_score").notNull(),
  reason: text("reason").notNull(),
  matchedSourceTitle: text("matched_source_title"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const DEFAULT_LINE_MESSAGE =
  "今週も夜21:30からやるよ！予定ある人は早めに教えて〜🎮";

export const lineSettings = pgTable("line_settings", {
  id: integer("id").primaryKey().notNull().default(1),
  adminUserId: text("admin_user_id"),
  groupId: text("group_id"),
  messageText: text("message_text").notNull().default(DEFAULT_LINE_MESSAGE),
  skippedDate: text("skipped_date"),
  lastSentAt: timestamp("last_sent_at"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type LineSettings = typeof lineSettings.$inferSelect;
export type NewLineSettings = typeof lineSettings.$inferInsert;

export const gameMemberTiers = pgTable(
  "game_member_tiers",
  {
    id: serial("id").primaryKey(),
    gameId: integer("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    memberId: text("member_id").notNull(),
    tier: text("tier").$type<GameTier | null>().default(null),
    tierOrder: integer("tier_order").notNull().default(0),
    score: real("score"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("game_member_tiers_game_member_unique").on(
      table.gameId,
      table.memberId
    ),
  ]
);

export type GameMemberTier = typeof gameMemberTiers.$inferSelect;
export type NewGameMemberTier = typeof gameMemberTiers.$inferInsert;

export const gameScreenshots = pgTable(
  "game_screenshots",
  {
    id: serial("id").primaryKey(),
    gameId: integer("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    uploadedBy: text("uploaded_by"),
    imageData: text("image_data").notNull(),
    caption: text("caption"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("game_screenshots_game_id_created_at_idx").on(
      table.gameId,
      table.createdAt
    ),
  ]
);

export type GameScreenshot = typeof gameScreenshots.$inferSelect;
export type NewGameScreenshot = typeof gameScreenshots.$inferInsert;

export const gamePlaytimes = pgTable(
  "game_playtimes",
  {
    id: serial("id").primaryKey(),
    gameId: integer("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    memberId: text("member_id").notNull(),
    playtimeMinutes: integer("playtime_minutes"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("game_playtimes_game_member_unique").on(
      table.gameId,
      table.memberId
    ),
  ]
);

export type GamePlaytime = typeof gamePlaytimes.$inferSelect;
export type NewGamePlaytime = typeof gamePlaytimes.$inferInsert;
