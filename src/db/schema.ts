import {
  pgTable,
  bigserial,
  text,
  doublePrecision,
  integer,
  bigint,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/**
 * TAPE — real-data-only store.
 * Every row in every table below is derived from an actual upstream fetch
 * (Yahoo Finance chart API, Google News RSS, Alpha Vantage). Nothing here
 * is ever seeded with fabricated values.
 */

/** Latest real quote per symbol (refreshed on a cooldown). */
export const quoteCache = pgTable("quote_cache", {
  symbol: text("symbol").primaryKey(),
  price: doublePrecision("price").notNull(),
  open: doublePrecision("open"),
  high: doublePrecision("high"),
  low: doublePrecision("low"),
  previousClose: doublePrecision("previous_close"),
  change: doublePrecision("change"),
  changePercent: doublePrecision("change_percent"),
  currency: text("currency").notNull().default("INR"),
  marketTime: timestamp("market_time", { withTimezone: true, mode: "date" }),
  provider: text("provider").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
});

/** Real historical daily price bars. */
export const priceBars = pgTable(
  "price_bars",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    symbol: text("symbol").notNull(),
    date: date("date").notNull(),
    open: doublePrecision("open"),
    high: doublePrecision("high"),
    low: doublePrecision("low"),
    close: doublePrecision("close").notNull(),
    volume: bigint("volume", { mode: "number" }),
  },
  (t) => [
    uniqueIndex("price_bars_symbol_date_idx").on(t.symbol, t.date),
    index("price_bars_symbol_idx").on(t.symbol),
  ],
);

/** Real fetched news items with computed sentiment. */
export const newsItems = pgTable(
  "news_items",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    symbol: text("symbol").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    source: text("source").notNull(),
    excerpt: text("excerpt"),
    publishedAt: timestamp("published_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    provider: text("provider").notNull(), // google_rss | alpha_vantage
    sentimentScore: doublePrecision("sentiment_score").notNull(),
    sentimentLabel: text("sentiment_label").notNull(), // bullish | neutral | bearish
    fetchedAt: timestamp("fetched_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("news_items_url_idx").on(t.url),
    index("news_items_symbol_pub_idx").on(t.symbol, t.publishedAt),
  ],
);

/** Daily aggregate sentiment computed from real stored news items. */
export const sentimentSnapshots = pgTable(
  "sentiment_snapshots",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    symbol: text("symbol").notNull(),
    date: date("date").notNull(),
    score: doublePrecision("score").notNull(),
    articleCount: integer("article_count").notNull(),
    bullishCount: integer("bullish_count").notNull().default(0),
    bearishCount: integer("bearish_count").notNull().default(0),
    neutralCount: integer("neutral_count").notNull().default(0),
    computedAt: timestamp("computed_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("sentiment_snapshots_symbol_date_idx").on(t.symbol, t.date),
    index("sentiment_snapshots_symbol_idx").on(t.symbol),
  ],
);

/** Real detected sentiment-shift alerts (in-app feed). */
export const alertEvents = pgTable(
  "alert_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    symbol: text("symbol").notNull(),
    kind: text("kind").notNull(), // SHIFT_UP | SHIFT_DOWN
    prevScore: doublePrecision("prev_score").notNull(),
    nextScore: doublePrecision("next_score").notNull(),
    delta: doublePrecision("delta").notNull(),
    message: text("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("alert_events_created_idx").on(t.createdAt)],
);

/** Anonymous-cookie watchlist (no PII stored). */
export const watchlistItems = pgTable(
  "watchlist_items",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    sessionId: text("session_id").notNull(),
    symbol: text("symbol").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("watchlist_session_symbol_idx").on(t.sessionId, t.symbol),
  ],
);

/** Key-value meta: refresh cooldowns, API budgets, fetch diagnostics. */
export const meta = pgTable("meta", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
});
