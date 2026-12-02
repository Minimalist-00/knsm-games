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
  isFavorite: boolean("is_favorite").notNull().default(false),
  genres: jsonb("genres").$type<string[]>().notNull().default([]),
  categories: jsonb("categories").$type<string[]>().notNull().default([]),
  isFree: boolean("is_free").notNull().default(false),
  priceInitial: integer("price_initial"),
  priceFinal: integer("price_final"),
  discountPercent: integer("discount_percent").notNull().default(0),
  comingSoon: boolean("coming_soon").notNull().default(false),
  releaseDateText: text("release_date_text").notNull().default("None"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  priceUpdatedAt: timestamp("price_updated_at").notNull().defaultNow(),
});

export type Game = typeof games.$inferSelect;
export type NewGame = typeof games.$inferInsert;
