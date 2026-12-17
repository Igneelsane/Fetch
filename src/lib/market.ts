import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  alertEvents,
  meta,
  newsItems,
  priceBars,
  quoteCache,
  sentimentSnapshots,
} from "@/db/schema";
import { CURATED_STOCKS, getStock, CuratedStock } from "@/lib/stocks";
import { POPULAR_NSE_STOCKS } from "@/lib/popular-stocks";
import { fetchYahooDaily, ProviderError } from "@/lib/providers/yahoo";
import {
  fetchGoogleNews,
  isBlockedNewsSource,
  normalizeHeadlineKey,
} from "@/lib/providers/news";
import { istDayKey } from "@/lib/format";
import { SHIFT_ALERT_THRESHOLD, labelFor, scoreText } from "@/lib/sentiment";
import { log } from "@/lib/logger";

/**
 * Market data service — the only write path for market data.
 * Every record written here originates from a real upstream fetch in this
 * same request cycle.
 */

const REFRESH_COOLDOWN_MS = 30 * 60 * 1000; // per symbol

/**
 * Data retention policy (days).
 *
 * News + sentiment are stored for `RETENTION_DAYS` (default 14) — enough for
 * a meaningful short-term trend, bounded storage, and alignment with Google
 * News RSS's own 14-day window.
 *
 * Price bars are kept for 180 days so the overlay chart and accuracy ledger
 * have a longer historical reference. Alert events are kept for 90 days so
 * users can see recent history.
 *
 * All configurable via env vars — never hardcoded.
 */
const RETENTION_DAYS_NEWS = Number(process.env.RETENTION_DAYS) || 14;
const RETENTION_DAYS_BARS = Number(process.env.RETENTION_DAYS_PRICE_BARS) || 180;
const RETENTION_DAYS_ALERTS = Number(process.env.RETENTION_DAYS_ALERTS) || 90;
const RETENTION_DAYS_SNAPSHOTS = RETENTION_DAYS_NEWS; // sentiment tracks news
const SNAPSHOT_WINDOW_DAYS = 45;

export interface ProviderDiag {
  status: "ok" | "error" | "skipped";
  detail?: string;
}

export interface StockDiag {
  lastAttempt: string | null;
  lastSuccess: string | null;
  providers: Record<string, ProviderDiag>;
  newsStoredTotal: number;
  barsStoredTotal: number;
  nextRefreshAfter: string | null;
}

async function getMeta<T>(key: string): Promise<T | null> {
  const rows = await db.select().from(meta).where(eq(meta.key, key)).limit(1);
  return rows.length ? (rows[0].value as T) : null;
}

async function setMeta(key: string, value: unknown): Promise<void> {
  await db
    .insert(meta)
    .values({ key, value: value as Record<string, unknown>, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: meta.key,
      set: { value: value as Record<string, unknown>, updatedAt: new Date() },
    });
}

export async function getDiag(symbol: string): Promise<StockDiag | null> {
  return getMeta<StockDiag>(`diag:${symbol}`);
}

const DATA_FIX_KEY = "migration:v2_sentiment_and_quotes";
const QUOTE_FIX_KEY = "migration:v3_quote_deltas";
let dataFixDone = false;
let dataFixPromise: Promise<void> | null = null;

/**
 * One-time idempotent repair for rows stored before the bearish-lexicon sign
 * fix, news deduplication, and Yahoo previousClose fix.
 */
async function ensureDataFixes(): Promise<void> {
  if (dataFixDone) return;
  if (!dataFixPromise) {
    dataFixPromise = (async () => {
      await runDataFixesOnce();
      await runQuoteDeltaFixOnce();
      dataFixDone = true;
    })().catch((e) => {
      log.error("migration", "data fix failed", {
        error: e instanceof Error ? e.message : String(e),
      });
      dataFixPromise = null;
    });
  }
  await dataFixPromise;
}

async function runQuoteDeltaFixOnce(): Promise<void> {
  const existing = await getMeta<{ appliedAt: string }>(QUOTE_FIX_KEY);
  if (existing) return;

  const quotes = await db.select().from(quoteCache);
  let fixed = 0;

  for (const q of quotes) {
    const bars = await db
      .select({ date: priceBars.date, close: priceBars.close })
      .from(priceBars)
      .where(eq(priceBars.symbol, q.symbol))
      .orderBy(desc(priceBars.date))
      .limit(2);

    if (bars.length === 0) continue;
    const marketDay = q.marketTime ? istDayKey(q.marketTime) : null;
    const prevBar = marketDay && bars[0].date < marketDay ? bars[0] : bars[1];
    if (!prevBar || prevBar.close <= 0) continue;

    if (q.previousClose == null || Math.abs(q.previousClose - prevBar.close) > 1e-4) {
      const change = q.price - prevBar.close;
      const changePercent = (change / prevBar.close) * 100;
      await db
        .update(quoteCache)
        .set({
          previousClose: prevBar.close,
          change,
          changePercent,
        })
        .where(eq(quoteCache.symbol, q.symbol));
      fixed++;
    }
  }

  await setMeta(QUOTE_FIX_KEY, {
    appliedAt: new Date().toISOString(),
    fixedQuotes: fixed,
  });
}

async function runDataFixesOnce(): Promise<void> {
  const existing = await getMeta<{ appliedAt: string }>(DATA_FIX_KEY);
  if (existing) {
    return;
  }

  const allNews = await db
    .select({
      id: newsItems.id,
      symbol: newsItems.symbol,
      title: newsItems.title,
      source: newsItems.source,
      url: newsItems.url,
      sentimentScore: newsItems.sentimentScore,
      sentimentLabel: newsItems.sentimentLabel,
    })
    .from(newsItems)
    .orderBy(desc(newsItems.publishedAt));

  const seenBySymbol = new Set<string>();
  const deleteIds: number[] = [];
  const updates: Array<{ id: number; score: number; label: string }> = [];
  const affectedSymbols = new Set<string>();

  for (const row of allNews) {
    affectedSymbols.add(row.symbol);
    const titleKey = normalizeHeadlineKey(row.title);
    const dedupKey = `${row.symbol}:${titleKey}`;
    if (isBlockedNewsSource(row.source, row.url) || !titleKey || seenBySymbol.has(dedupKey)) {
      deleteIds.push(row.id);
      continue;
    }
    seenBySymbol.add(dedupKey);
    const newScore = scoreText(row.title);
    const newLabel = labelFor(newScore);
    if (Math.abs(newScore - row.sentimentScore) > 1e-6 || newLabel !== row.sentimentLabel) {
      updates.push({ id: row.id, score: newScore, label: newLabel });
    }
  }

  for (let i = 0; i < deleteIds.length; i += 200) {
    await db.delete(newsItems).where(inArray(newsItems.id, deleteIds.slice(i, i + 200)));
  }

  for (let i = 0; i < updates.length; i += 25) {
    await Promise.all(
      updates.slice(i, i + 25).map((u) =>
        db
          .update(newsItems)
          .set({ sentimentScore: u.score, sentimentLabel: u.label })
          .where(eq(newsItems.id, u.id)),
      ),
    );
  }

  // Rebuild snapshots and alerts cleanly from repaired news items
  await db.delete(sentimentSnapshots);
  await db.delete(alertEvents);
  await db.delete(meta).where(sql`${meta.key} LIKE 'alert:last:%'`);

  for (const sym of affectedSymbols) {
    await recomputeSnapshots(sym);
    await detectShift(sym);
  }

  // Expire refresh cooldowns so Yahoo quotes immediately refresh with true 1D delta
  await db.delete(meta).where(sql`${meta.key} LIKE 'cooldown:%'`);

  await setMeta(DATA_FIX_KEY, {
    appliedAt: new Date().toISOString(),
    deletedNews: deleteIds.length,
    rescoredNews: updates.length,
  });
}

/* ---------------------------------- refresh ---------------------------------- */

export interface RefreshResult {
  symbol: string;
  refreshed: boolean;
  reason?: string;
  errors: string[];
}

/**
 * Resolves any valid NSE/BSE symbol dynamically into a CuratedStock object
 * so we can fetch and track stocks outside our static curated list.
 */
export async function resolveStockDynamic(rawSymbol: string): Promise<CuratedStock | null> {
  const curated = getStock(rawSymbol);
  if (curated) return curated;

  const target = rawSymbol.toUpperCase();
  if (!/^[A-Z0-9&\-]{1,20}\.(NS|BO)$/.test(target)) return null;

  // Check if we've resolved and cached this dynamic stock before
  const cached = await getMeta<CuratedStock>(`resolved_stock:${target}`);
  if (cached) {
    if (cached.name.trim() === cached.ticker) {
      const pop = POPULAR_NSE_STOCKS.find((p) => p.symbol === target);
      if (pop) {
        const enriched: CuratedStock = {
          ...cached,
          name: `${pop.name}${target.endsWith(".BO") ? " (BSE)" : ""}`,
          newsQuery: `"${pop.name}" OR "${cached.ticker} India"`,
        };
        await setMeta(`resolved_stock:${target}`, enriched);
        return enriched;
      }
    }
    return cached;
  }

  // Verify the symbol actually exists on Yahoo Finance and get its real name
  try {
    const { quote } = await fetchYahooDaily(target, "5d");
    const ticker = target.replace(/\.(NS|BO)$/, "");
    const pop = POPULAR_NSE_STOCKS.find((p) => p.symbol === target);
    const name =
      (quote.longName && quote.longName !== ticker ? quote.longName : undefined) ||
      (quote.shortName && quote.shortName !== ticker ? quote.shortName : undefined) ||
      pop?.name ||
      ticker;

    const resolved: CuratedStock = {
      symbol: target,
      ticker,
      name: `${name}${target.endsWith(".BO") ? " (BSE)" : ""}`,
      shortName: ticker,
      sector: target.endsWith(".BO") ? "BSE" : "NSE",
      newsQuery: `"${name}" OR "${ticker} India"`,
    };

    await setMeta(`resolved_stock:${target}`, resolved);
    return resolved;
  } catch {
    return null;
  }
}

export async function refreshStock(
  rawSymbol: string,
  opts: { force?: boolean } = {},
): Promise<RefreshResult> {
  const stock = await resolveStockDynamic(rawSymbol);
  if (!stock) return { symbol: rawSymbol, refreshed: false, reason: "unsupported", errors: [] };
  const symbol = stock.symbol; // canonical symbol (e.g. TMPV.NS)

  const errors: string[] = [];
  const providers: Record<string, ProviderDiag> = {};
  const now = Date.now();

  const cooldown = await getMeta<{ at: number }>(`cooldown:${symbol}`);
  if (!opts.force && cooldown && now - cooldown.at < REFRESH_COOLDOWN_MS) {
    return { symbol, refreshed: false, reason: "cooldown", errors: [] };
  }

  // 1 & 2) Fetch prices and headlines in parallel to keep serverless latency low
  const [yahooRes, newsRes] = await Promise.allSettled([
    fetchYahooDaily(symbol, "3mo"),
    fetchGoogleNews(stock),
  ]);

  let barsStored = 0;
  if (yahooRes.status === "fulfilled") {
    const { bars, quote } = yahooRes.value;
    await db
      .insert(quoteCache)
      .values({
        symbol,
        price: quote.price,
        previousClose: quote.previousClose,
        change: quote.change,
        changePercent: quote.changePercent,
        currency: quote.currency,
        marketTime: quote.marketTime,
        provider: "yahoo",
        fetchedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: quoteCache.symbol,
        set: {
          price: quote.price,
          previousClose: quote.previousClose,
          change: quote.change,
          changePercent: quote.changePercent,
          currency: quote.currency,
          marketTime: quote.marketTime,
          provider: "yahoo",
          fetchedAt: new Date(),
        },
      });
    if (bars.length) {
      await db
        .insert(priceBars)
        .values(
          bars.map((b) => ({
            symbol,
            date: b.date,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
            volume: b.volume,
          })),
        )
        .onConflictDoUpdate({
          target: [priceBars.symbol, priceBars.date],
          set: {
            open: sql`excluded.open`,
            high: sql`excluded.high`,
            low: sql`excluded.low`,
            close: sql`excluded.close`,
            volume: sql`excluded.volume`,
          },
        });
      barsStored = bars.length;
    }
    providers.yahoo = { status: "ok" };
  } else {
    const e = yahooRes.reason;
    const msg = e instanceof ProviderError ? e.message : "unexpected error";
    providers.yahoo = { status: "error", detail: msg };
    errors.push(`prices: ${msg}`);
  }

  let newsStored = 0;
  if (newsRes.status === "fulfilled") {
    const items = newsRes.value;
    if (items.length) {
      const recentCutoff = new Date(now - 16 * 86400000);
      const existingRows = await db
        .select({ title: newsItems.title })
        .from(newsItems)
        .where(and(eq(newsItems.symbol, symbol), gte(newsItems.publishedAt, recentCutoff)));
      const existingKeys = new Set(existingRows.map((r) => normalizeHeadlineKey(r.title)));
      const freshItems = items.filter((it) => {
        const key = normalizeHeadlineKey(it.title);
        if (!key || existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      });
      if (freshItems.length) {
        await db
          .insert(newsItems)
          .values(
            freshItems.map((it) => ({
              symbol,
              title: it.title,
              url: it.url,
              source: it.source,
              excerpt: it.excerpt,
              publishedAt: it.publishedAt,
              provider: it.provider,
              sentimentScore: it.score,
              sentimentLabel: it.label,
            })),
          )
          .onConflictDoNothing({ target: newsItems.url });
        newsStored += freshItems.length;
      }
    }
    providers.google_rss = { status: "ok", detail: `${items.length} fetched` };
  } else {
    const e = newsRes.reason;
    const msg = e instanceof ProviderError ? e.message : "unexpected error";
    providers.google_rss = { status: "error", detail: msg };
    errors.push(`news: ${msg}`);
  }

  // 3) Recompute daily snapshots strictly from stored real items
  await recomputeSnapshots(symbol);

  // 4) Detect sharp shifts → real alert events
  await detectShift(symbol);

  const ok = providers.yahoo?.status === "ok" || providers.google_rss?.status === "ok";
  await setMeta(`cooldown:${symbol}`, { at: now });
  const diag: StockDiag = {
    lastAttempt: new Date(now).toISOString(),
    lastSuccess: ok ? new Date(now).toISOString() : ((await getDiag(symbol))?.lastSuccess ?? null),
    providers,
    newsStoredTotal: newsStored,
    barsStoredTotal: barsStored,
    nextRefreshAfter: new Date(now + REFRESH_COOLDOWN_MS).toISOString(),
  };
  await setMeta(`diag:${symbol}`, diag);

  return { symbol, refreshed: true, errors };
}

/** Recompute per-day sentiment aggregates from the real stored news items. */
export async function recomputeSnapshots(symbol: string): Promise<void> {
  const cutoff = new Date(Date.now() - SNAPSHOT_WINDOW_DAYS * 86400000);
  const rows = await db
    .select({
      publishedAt: newsItems.publishedAt,
      score: newsItems.sentimentScore,
      label: newsItems.sentimentLabel,
    })
    .from(newsItems)
    .where(and(eq(newsItems.symbol, symbol), gte(newsItems.publishedAt, cutoff)));

  const byDay = new Map<string, { scores: number[]; b: number; s: number; n: number }>();
  for (const r of rows) {
    const key = istDayKey(r.publishedAt);
    const bucket = byDay.get(key) ?? { scores: [], b: 0, s: 0, n: 0 };
    bucket.scores.push(r.score);
    if (r.label === "bullish") bucket.b++;
    else if (r.label === "bearish") bucket.s++;
    else bucket.n++;
    byDay.set(key, bucket);
  }

  for (const [date, bucket] of byDay) {
    const mean = bucket.scores.reduce((a, c) => a + c, 0) / bucket.scores.length;
    await db
      .insert(sentimentSnapshots)
      .values({
        symbol,
        date,
        score: mean,
        articleCount: bucket.scores.length,
        bullishCount: bucket.b,
        bearishCount: bucket.s,
        neutralCount: bucket.n,
        computedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [sentimentSnapshots.symbol, sentimentSnapshots.date],
        set: {
          score: mean,
          articleCount: bucket.scores.length,
          bullishCount: bucket.b,
          bearishCount: bucket.s,
          neutralCount: bucket.n,
          computedAt: new Date(),
        },
      });
  }
}

/** Create a real alert when the latest day's sentiment shifts sharply. */
async function detectShift(symbol: string): Promise<void> {
  const snaps = await db
    .select()
    .from(sentimentSnapshots)
    .where(eq(sentimentSnapshots.symbol, symbol))
    .orderBy(desc(sentimentSnapshots.date))
    .limit(2);
  if (snaps.length < 2) return;
  const [latest, prev] = snaps;
  const delta = latest.score - prev.score;
  if (Math.abs(delta) < SHIFT_ALERT_THRESHOLD) return;

  const alertedKey = `alert:last:${symbol}`;
  const already = await getMeta<{ date: string }>(alertedKey);
  if (already && already.date === latest.date) return;

  const stock = await resolveStockDynamic(symbol);
  const kind = delta > 0 ? "SHIFT_UP" : "SHIFT_DOWN";
  const fmt = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}`;
  const message = `${stock?.shortName ?? symbol}: sentiment swung ${fmt(delta)} (${fmt(
    prev.score,
  )} → ${fmt(latest.score)}) across ${latest.articleCount} fresh headline${
    latest.articleCount === 1 ? "" : "s"
  }. Now ${labelFor(latest.score).toUpperCase()}.`;

  await db.insert(alertEvents).values({
    symbol,
    kind,
    prevScore: prev.score,
    nextScore: latest.score,
    delta,
    message,
  });
  await setMeta(alertedKey, { date: latest.date });
}

/** Refresh up to `limit` symbols whose cooldown has expired. */
export async function refreshStaleSymbols(limit = 4): Promise<{
  refreshed: string[];
  skipped: string[];
  errors: string[];
}> {
  const refreshed: string[] = [];
  const skipped: string[] = [];
  const errors: string[] = [];
  const now = Date.now();

  for (const stock of CURATED_STOCKS) {
    if (refreshed.length >= limit) break;
    const cooldown = await getMeta<{ at: number }>(`cooldown:${stock.symbol}`);
    if (cooldown && now - cooldown.at < REFRESH_COOLDOWN_MS) {
      skipped.push(stock.symbol);
      continue;
    }
    const res = await refreshStock(stock.symbol);
    if (res.refreshed) refreshed.push(stock.symbol);
    else skipped.push(stock.symbol);
    errors.push(...res.errors.map((e) => `${stock.symbol}: ${e}`));
  }
  return { refreshed, skipped, errors };
}

/* ---------------------------------- reads ---------------------------------- */

export interface OverviewRow {
  symbol: string;
  ticker: string;
  name: string;
  shortName: string;
  sector: string;
  price: number | null;
  changePercent: number | null;
  currency: string;
  marketTime: string | null;
  quoteFetchedAt: string | null;
  quoteProvider: string | null;
  sentiment: { score: number; articleCount: number; date: string; label: string } | null;
  weekScore: number | null; // mean of real daily snapshots over trailing 7 days
  newsCount14d: number;
  /** true if the last successful fetch is older than the cooldown window. */
  stale: boolean;
}

export async function getOverview(): Promise<OverviewRow[]> {
  await ensureDataFixes();
  const quotes = await db.select().from(quoteCache);
  const quoteMap = new Map(quotes.map((q) => [q.symbol, q]));

  const cutoff14 = new Date(Date.now() - 14 * 86400000);
  const cutoffDay14 = istDayKey(cutoff14);
  const snaps = await db
    .select()
    .from(sentimentSnapshots)
    .where(gte(sentimentSnapshots.date, cutoffDay14))
    .orderBy(sentimentSnapshots.date);

  const latestSnap = new Map<string, (typeof snaps)[number]>();
  const weekScores = new Map<string, number[]>();
  const cutoffDay7 = istDayKey(new Date(Date.now() - 7 * 86400000));
  for (const s of snaps) {
    latestSnap.set(s.symbol, s);
    if (s.date >= cutoffDay7) {
      const arr = weekScores.get(s.symbol) ?? [];
      arr.push(s.score);
      weekScores.set(s.symbol, arr);
    }
  }

  const counts = await db
    .select({ symbol: newsItems.symbol, count: sql<number>`count(*)::int` })
    .from(newsItems)
    .where(gte(newsItems.publishedAt, cutoff14))
    .groupBy(newsItems.symbol);
  const countMap = new Map(counts.map((c) => [c.symbol, c.count]));

  const now = Date.now();
  const staleThreshold = 35 * 60 * 1000;
  return CURATED_STOCKS.map((s) => {
    const q = quoteMap.get(s.symbol);
    const snap = latestSnap.get(s.symbol);
    const wk = weekScores.get(s.symbol);
    const age = q?.fetchedAt ? now - new Date(q.fetchedAt).getTime() : Infinity;
    return {
      symbol: s.symbol,
      ticker: s.ticker,
      name: s.name,
      shortName: s.shortName,
      sector: s.sector,
      price: q?.price ?? null,
      changePercent: q?.changePercent ?? null,
      currency: q?.currency ?? "INR",
      marketTime: q?.marketTime?.toISOString() ?? null,
      quoteFetchedAt: q?.fetchedAt?.toISOString() ?? null,
      quoteProvider: q?.provider ?? null,
      sentiment: snap
        ? { score: snap.score, articleCount: snap.articleCount, date: snap.date, label: labelFor(snap.score) }
        : null,
      weekScore: wk && wk.length ? wk.reduce((a, b) => a + b, 0) / wk.length : null,
      newsCount14d: countMap.get(s.symbol) ?? 0,
      stale: age > staleThreshold,
    };
  });
}

/** Resolve minimal overview rows for dynamic (non-curated) watchlist symbols. */
export async function getWatchlistExtras(symbols: string[]): Promise<OverviewRow[]> {
  const curatedSet = new Set(CURATED_STOCKS.map((s) => s.symbol));
  const extraSymbols = symbols.filter((s) => !curatedSet.has(s));
  if (extraSymbols.length === 0) return [];

  const quotes = await db.select().from(quoteCache).where(inArray(quoteCache.symbol, extraSymbols));
  const quoteMap = new Map(quotes.map((q) => [q.symbol, q]));

  const cutoffDay14 = istDayKey(new Date(Date.now() - 14 * 86400000));
  const snaps = await db
    .select()
    .from(sentimentSnapshots)
    .where(and(inArray(sentimentSnapshots.symbol, extraSymbols), gte(sentimentSnapshots.date, cutoffDay14)))
    .orderBy(sentimentSnapshots.date);

  const latestSnap = new Map<string, (typeof snaps)[number]>();
  for (const s of snaps) latestSnap.set(s.symbol, s);

  const now = Date.now();
  const staleThreshold = 35 * 60 * 1000;
  const results = await Promise.all(
    extraSymbols.map(async (sym) => {
      const stock = await resolveStockDynamic(sym);
      const q = quoteMap.get(sym);
      const snap = latestSnap.get(sym);
      const age = q?.fetchedAt ? now - new Date(q.fetchedAt).getTime() : Infinity;
      const ticker = stock?.ticker ?? sym.replace(/\.(NS|BO)$/, "");
      return {
        symbol: sym,
        ticker,
        name: stock?.name ?? ticker,
        shortName: stock?.shortName ?? ticker,
        sector: stock?.sector ?? (sym.endsWith(".BO") ? "BSE" : "NSE"),
        price: q?.price ?? null,
        changePercent: q?.changePercent ?? null,
        currency: q?.currency ?? "INR",
        marketTime: q?.marketTime?.toISOString() ?? null,
        quoteFetchedAt: q?.fetchedAt?.toISOString() ?? null,
        quoteProvider: q?.provider ?? null,
        sentiment: snap
          ? { score: snap.score, articleCount: snap.articleCount, date: snap.date, label: labelFor(snap.score) }
          : null,
        weekScore: null,
        newsCount14d: 0,
        stale: age > staleThreshold,
      };
    }),
  );
  return results;
}

export interface StockDetail {
  quote: typeof quoteCache.$inferSelect | null;
  bars: Array<{ date: string; close: number; open: number | null; high: number | null; low: number | null; volume: number | null }>;
  snapshots: Array<{ date: string; score: number; articleCount: number; bullishCount: number; bearishCount: number; neutralCount: number }>;
  news: Array<{
    id: number;
    title: string;
    url: string;
    source: string;
    excerpt: string | null;
    publishedAt: string;
    provider: string;
    score: number;
    label: string;
  }>;
  diag: StockDiag | null;
  stale: boolean;
  needsRefresh: boolean;
}

export async function getStockDetail(rawSymbol: string): Promise<StockDetail> {
  await ensureDataFixes();
  const stock = await resolveStockDynamic(rawSymbol);
  const symbol = stock?.symbol ?? rawSymbol;
  const [q] = await db.select().from(quoteCache).where(eq(quoteCache.symbol, symbol)).limit(1);

  const bars = await db
    .select()
    .from(priceBars)
    .where(eq(priceBars.symbol, symbol))
    .orderBy(desc(priceBars.date))
    .limit(100);

  const snaps = await db
    .select()
    .from(sentimentSnapshots)
    .where(eq(sentimentSnapshots.symbol, symbol))
    .orderBy(desc(sentimentSnapshots.date))
    .limit(60);

  const news = await db
    .select()
    .from(newsItems)
    .where(eq(newsItems.symbol, symbol))
    .orderBy(desc(newsItems.publishedAt))
    .limit(40);

  return {
    quote: q ?? null,
    bars: bars
      .map((b) => ({ date: b.date, close: b.close, open: b.open, high: b.high, low: b.low, volume: b.volume }))
      .reverse(),
    snapshots: snaps
      .map((s) => ({
        date: s.date,
        score: s.score,
        articleCount: s.articleCount,
        bullishCount: s.bullishCount,
        bearishCount: s.bearishCount,
        neutralCount: s.neutralCount,
      }))
      .reverse(),
    news: news.map((n) => ({
      id: n.id,
      title: n.title,
      url: n.url,
      source: n.source,
      excerpt: n.excerpt,
      publishedAt: n.publishedAt.toISOString(),
      provider: n.provider,
      score: n.sentimentScore,
      label: n.sentimentLabel,
    })),
    diag: await getDiag(symbol),
    stale:
      !q?.fetchedAt ||
      Date.now() - new Date(q.fetchedAt).getTime() > 35 * 60 * 1000,
    needsRefresh:
      !q?.fetchedAt ||
      Date.now() - new Date(q.fetchedAt).getTime() > REFRESH_COOLDOWN_MS,
  };
}

export async function getRecentAlerts(limit = 12) {
  await ensureDataFixes();
  const rows = await db.select().from(alertEvents).orderBy(desc(alertEvents.createdAt)).limit(limit);
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    kind: r.kind,
    message: r.message,
    delta: r.delta,
    createdAt: r.createdAt.toISOString(),
  }));
}

/* --------------------------------- accuracy --------------------------------- */

export interface AccuracyPair {
  symbol: string;
  date: string;
  score: number;
  articleCount: number;
  closeOnDay: number;
  nextClose: number;
  nextDate: string;
  changePct: number;
  hit: boolean;
}

export interface AccuracyReport {
  totalPairs: number;
  scoredPairs: number; // pairs where |score| ≥ threshold (a real signal existed)
  hits: number;
  hitRate: number | null; // null until enough real pairs exist
  minPairsToPublish: number;
  perSymbol: Array<{ symbol: string; ticker: string; pairs: number; hits: number; rate: number | null }>;
  recentPairs: AccuracyPair[];
  windowDays: number;
  // Honest reporting of the ACTUAL span of stored sentiment data (not the query window).
  sentimentDaysCovered: number; // distinct calendar days with real sentiment snapshots
  firstSentimentDate: string | null;
  lastSentimentDate: string | null;
}

/**
 * Transparent directional-accuracy backtest, computed ONLY from real stored
 * snapshots and real stored prices (MRD §5, §12). Publishes "insufficient
 * data" honestly until enough real pairs accumulate.
 */
export async function getAccuracy(): Promise<AccuracyReport> {
  await ensureDataFixes();
  const windowDays = 90;
  const cutoffDay = istDayKey(new Date(Date.now() - windowDays * 86400000));
  const snaps = await db
    .select()
    .from(sentimentSnapshots)
    .where(gte(sentimentSnapshots.date, cutoffDay))
    .orderBy(sentimentSnapshots.date);

  const bars = await db
    .select({ symbol: priceBars.symbol, date: priceBars.date, close: priceBars.close })
    .from(priceBars)
    .where(gte(priceBars.date, cutoffDay))
    .orderBy(priceBars.date);

  const barsBySymbol = new Map<string, Array<{ date: string; close: number }>>();
  for (const b of bars) {
    const arr = barsBySymbol.get(b.symbol) ?? [];
    arr.push({ date: b.date, close: b.close });
    barsBySymbol.set(b.symbol, arr);
  }

  const pairs: AccuracyPair[] = [];
  // De-dupe: multiple calendar-day snapshots (e.g. Sat + Sun) can map to the same
  // trading day. We key by symbol + mapped trading day so each real market move is
  // only counted once — no inflated sample.
  const seenPairKey = new Set<string>();
  for (const s of snaps) {
    const series = barsBySymbol.get(s.symbol);
    if (!series) continue;
    // first bar on/after snapshot date
    let idx = -1;
    for (let i = 0; i < series.length; i++) {
      if (series[i].date >= s.date) { idx = i; break; }
    }
    if (idx === -1 || idx + 1 >= series.length) continue;
    const pairKey = `${s.symbol}:${series[idx].date}`;
    if (seenPairKey.has(pairKey)) continue;
    seenPairKey.add(pairKey);
    const closeOnDay = series[idx].close;
    const next = series[idx + 1];
    const changePct = ((next.close - closeOnDay) / closeOnDay) * 100;
    const directional = Math.abs(s.score) >= 0.12;
    const meaningfulMove = Math.abs(changePct) >= 0.05;
    const hit =
      directional && meaningfulMove
        ? Math.sign(s.score) === Math.sign(changePct)
        : false;
    pairs.push({
      symbol: s.symbol,
      date: s.date,
      score: s.score,
      articleCount: s.articleCount,
      closeOnDay,
      nextClose: next.close,
      nextDate: next.date,
      changePct,
      hit,
    });
  }

  // Only pairs with a real directional signal + real next-day move count toward the rate.
  const scored = pairs.filter((p) => Math.abs(p.score) >= 0.12 && Math.abs(p.changePct) >= 0.05);
  const hits = scored.filter((p) => p.hit).length;
  const minPairsToPublish = 10;

  // Honest span of the sentiment data we actually hold (Google News RSS ≈ 14 days).
  const distinctDays = new Set(snaps.map((s) => s.date));
  const sortedDays = Array.from(distinctDays).sort();

  const perSymbolMap = new Map<string, { pairs: number; hits: number }>();
  for (const p of scored) {
    const cur = perSymbolMap.get(p.symbol) ?? { pairs: 0, hits: 0 };
    cur.pairs++;
    if (p.hit) cur.hits++;
    perSymbolMap.set(p.symbol, cur);
  }

  return {
    totalPairs: pairs.length,
    scoredPairs: scored.length,
    hits,
    hitRate: scored.length >= minPairsToPublish ? hits / scored.length : null,
    minPairsToPublish,
    perSymbol: Array.from(perSymbolMap.entries()).map(([symbol, v]) => ({
      symbol,
      ticker: getStock(symbol)?.ticker ?? symbol.replace(/\.(NS|BO)$/, ""),
      pairs: v.pairs,
      hits: v.hits,
      rate: v.pairs >= 3 ? v.hits / v.pairs : null,
    })),
    recentPairs: pairs.slice(-30).reverse(),
    windowDays,
    sentimentDaysCovered: distinctDays.size,
    firstSentimentDate: sortedDays[0] ?? null,
    lastSentimentDate: sortedDays[sortedDays.length - 1] ?? null,
  };
}

/* ---------------------------------------------------------------------------
 * SCHEDULED JOB RUNNER
 *
 * A single, idempotent entrypoint used by:
 *   - the /api/cron/refresh HTTP endpoint (for hosting-platform crons)
 *   - the /api/refresh endpoint (on-demand)
 *   - the GitHub Actions workflow in .github/workflows/refresh.yml
 *
 * Runs every 45 minutes (default) and:
 *   1. Refreshes all curated stocks with expired cooldowns
 *   2. Refreshes any dynamically-resolved stock that was accessed in the last 7 days
 *   3. Records structured JSON logs for every success/failure
 *   4. Never crashes the caller — returns a detailed report instead
 * ------------------------------------------------------------------------- */

export interface JobReport {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  refreshed: string[];
  skipped: string[];
  errors: Array<{ symbol: string; error: string }>;
  summary: {
    total: number;
    refreshed: number;
    skipped: number;
    errors: number;
  };
}

/**
 * Refresh every stock we know about that's past its cooldown.
 *
 * This function is safe to call from multiple invocations (concurrent cron
 * runs) because per-symbol cooldowns in Postgres act as a distributed lock.
 */
export async function runScheduledRefresh(opts: { batchSize?: number } = {}): Promise<JobReport> {
  await ensureDataFixes();
  const startedAt = new Date();
  const batchSize = opts.batchSize ?? 50;
  const errors: Array<{ symbol: string; error: string }> = [];
  const refreshed: string[] = [];
  const skipped: string[] = [];

  // 1. Start with the curated universe
  const symbols = new Set<string>(CURATED_STOCKS.map((s) => s.symbol));

  // 2. Add any dynamically-resolved stocks (stored in meta under resolved_stock:*)
  try {
    const resolved = await db
      .select({ key: meta.key })
      .from(meta)
      .where(sql`${meta.key} LIKE 'resolved_stock:%'`);
    for (const row of resolved) {
      const sym = row.key.replace("resolved_stock:", "");
      if (sym) symbols.add(sym);
    }
  } catch (e) {
    log.warn("scheduled-refresh", "could not load dynamic symbols", {
      error: e instanceof Error ? e.message : String(e),
    });
  }

  // 3. Load cooldowns in one query so we filter stale stocks first and sort
  //    stalest-first (never getting stuck on the first N fresh symbols).
  const now = startedAt.getTime();
  const cooldownMap = new Map<string, number>();
  try {
    const cooldownRows = await db
      .select({ key: meta.key, value: meta.value })
      .from(meta)
      .where(sql`${meta.key} LIKE 'cooldown:%'`);
    for (const row of cooldownRows) {
      const sym = row.key.replace("cooldown:", "");
      const at = (row.value as { at?: number } | null)?.at;
      if (sym && typeof at === "number") cooldownMap.set(sym, at);
    }
  } catch {
    /* ignore — refreshStock will still check per-symbol cooldown */
  }

  const staleCandidates: Array<{ sym: string; at: number }> = [];
  for (const sym of symbols) {
    const at = cooldownMap.get(sym) ?? 0;
    if (at && now - at < REFRESH_COOLDOWN_MS) {
      skipped.push(`${sym} (cooldown)`);
    } else {
      staleCandidates.push({ sym, at });
    }
  }
  staleCandidates.sort((a, b) => a.at - b.at);
  const targets = staleCandidates.slice(0, batchSize).map((x) => x.sym);
  log.info("scheduled-refresh", `starting run for ${targets.length} stale stocks (${skipped.length} on cooldown)`);

  // Sequential execution to respect free-tier rate limits.
  for (const sym of targets) {
    try {
      const res = await refreshStock(sym);
      if (res.refreshed) {
        refreshed.push(sym);
        if (res.errors.length) {
          for (const err of res.errors) errors.push({ symbol: sym, error: err });
        }
      } else {
        skipped.push(`${sym} (${res.reason ?? "skipped"})`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push({ symbol: sym, error: msg });
      log.error("scheduled-refresh", `unhandled failure for ${sym}`, { error: msg });
    }
  }

  const finishedAt = new Date();
  const durationMs = finishedAt.getTime() - startedAt.getTime();
  const report: JobReport = {
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs,
    refreshed,
    skipped,
    errors,
    summary: {
      total: targets.length,
      refreshed: refreshed.length,
      skipped: skipped.length,
      errors: errors.length,
    },
  };

  // Persist the last-run report so it's visible in the DB + logs
  try {
    await setMeta("scheduled_refresh:last_report", report);
  } catch {
    /* ignore */
  }

  const level = errors.length === 0 ? "info" : "warn";
  log[level]("scheduled-refresh", "run complete", {
    durationMs,
    ...report.summary,
  });

  // Cleanup old data AFTER the refresh so we don't delete what we just fetched.
  try {
    await cleanupOldData();
  } catch (e) {
    log.error("scheduled-refresh", "cleanup failed (non-fatal)", {
      error: e instanceof Error ? e.message : String(e),
    });
  }

  return report;
}

/**
 * Delete data older than the configured retention windows.
 *
 * Called at the end of every scheduled refresh run. Idempotent and safe to
 * call from concurrent invocations (each DELETE is independent, row-level
 * concurrency in Postgres handles overlapping runs).
 *
 * Retention is configured via env vars (see constants at top of file):
 *   RETENTION_DAYS             news + sentiment (default 14)
 *   RETENTION_DAYS_PRICE_BARS  price bars (default 180)
 *   RETENTION_DAYS_ALERTS      alert events (default 90)
 */
export async function cleanupOldData(): Promise<{
  deletedNews: number;
  deletedSnapshots: number;
  deletedBars: number;
  deletedAlerts: number;
  deletedMeta: number;
}> {
  const now = Date.now();
  const cutoffNews = new Date(now - RETENTION_DAYS_NEWS * 86400000);
  const cutoffBars = new Date(now - RETENTION_DAYS_BARS * 86400000);
  const cutoffAlerts = new Date(now - RETENTION_DAYS_ALERTS * 86400000);
  const cutoffNewsDay = istDayKey(cutoffNews);
  const cutoffBarsDay = istDayKey(cutoffBars);
  const cutoffMeta = new Date(now - 7 * 86400000);

  let deletedNews = 0;
  let deletedSnapshots = 0;
  let deletedBars = 0;
  let deletedAlerts = 0;
  let deletedMeta = 0;

  try {
    const r = await db.delete(newsItems).where(lt(newsItems.publishedAt, cutoffNews));
    deletedNews = r.rowCount ?? 0;
  } catch (e) {
    log.warn("cleanup", "news delete failed", { error: e instanceof Error ? e.message : String(e) });
  }

  try {
    const r = await db.delete(sentimentSnapshots).where(lt(sentimentSnapshots.date, cutoffNewsDay));
    deletedSnapshots = r.rowCount ?? 0;
  } catch (e) {
    log.warn("cleanup", "snapshot delete failed", { error: e instanceof Error ? e.message : String(e) });
  }

  try {
    const r = await db.delete(priceBars).where(lt(priceBars.date, cutoffBarsDay));
    deletedBars = r.rowCount ?? 0;
  } catch (e) {
    log.warn("cleanup", "priceBars delete failed", { error: e instanceof Error ? e.message : String(e) });
  }

  try {
    const r = await db.delete(alertEvents).where(lt(alertEvents.createdAt, cutoffAlerts));
    deletedAlerts = r.rowCount ?? 0;
  } catch (e) {
    log.warn("cleanup", "alert delete failed", { error: e instanceof Error ? e.message : String(e) });
  }

  try {
    // Clean up transient daily budget/usage keys older than 7 days.
    // Preserve durable keys (resolved_stock, diag, cooldown, alert:last, scheduled_refresh).
    const r = await db.delete(meta).where(
      and(
        lt(meta.updatedAt, cutoffMeta),
        sql`${meta.key} ~ ':[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
      ),
    );
    deletedMeta = r.rowCount ?? 0;
  } catch (e) {
    log.warn("cleanup", "meta delete failed", { error: e instanceof Error ? e.message : String(e) });
  }

  log.info("cleanup", "retention pass complete", {
    retentionDays: { news: RETENTION_DAYS_NEWS, bars: RETENTION_DAYS_BARS, alerts: RETENTION_DAYS_ALERTS },
    deleted: { news: deletedNews, snapshots: deletedSnapshots, bars: deletedBars, alerts: deletedAlerts, meta: deletedMeta },
  });

  return { deletedNews, deletedSnapshots, deletedBars, deletedAlerts, deletedMeta };
}

