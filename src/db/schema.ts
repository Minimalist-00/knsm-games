import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";

export type GameStatus = "wishlist" | "played";

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  steamAppId: integer("steam_app_id").notNull().unique(),
  title: text("title").notNull(),
  headerImage: text("header_image").notNull(),
  storeUrl: text("store_url").notNull(),
  status: text("status").$type<GameStatus>().notNull().default("wishlist"),
  memo: text("memo").notNull().default(""),
  playerCount: text("player_count").notNull().default(""),
  maxPlayers: integer("max_players"),
  memberIds: jsonb("member_ids")
    .$type<string[]>()
    .notNull()
    .default(["member_1", "member_2", "member_3", "member_4"]),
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
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  priceUpdatedAt: timestamp("price_updated_at").notNull().defaultNow(),
});

export type Game = typeof games.$inferSelect;
export type NewGame = typeof games.$inferInsert;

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
