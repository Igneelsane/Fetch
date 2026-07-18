import { istDayKey } from "@/lib/format";
import { reliableFetch } from "@/lib/retry";
import { log } from "@/lib/logger";
import { BUDGETS, checkAndConsume } from "@/lib/budget";

/**
 * Real price data provider — Yahoo Finance public chart API.
 *
 * Reliability:
 *  - 3 attempts with exponential backoff + jitter
 *  - 12s hard timeout per attempt
 *  - Daily budget enforcement (never burn through free tier)
 *  - All failures logged as structured JSON
 */

export class ProviderError extends Error {
  constructor(
    public readonly provider: string,
    message: string,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export interface PriceBar {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number | null;
}

export interface QuoteData {
  price: number;
  previousClose: number | null;
  change: number | null;
  changePercent: number | null;
  currency: string;
  marketTime: Date | null;
  longName?: string;
  shortName?: string;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

async function fetchSingleYahoo(
  sym: string,
  range: string,
): Promise<{ bars: PriceBar[]; quote: QuoteData }> {
  const budget = await checkAndConsume(BUDGETS.YAHOO_CHART);
  if (!budget.ok) {
    log.warn("yahoo", `daily budget exhausted (${budget.used}/${budget.limit})`);
    throw new ProviderError("yahoo", `daily budget exhausted: ${budget.used}/${budget.limit}`);
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    sym,
  )}?range=${range}&interval=1d&includePrePost=false`;

  let res: Response;
  try {
    res = await reliableFetch(
      url,
      { headers: { "User-Agent": UA, Accept: "application/json" } },
      { maxAttempts: 3, initialDelayMs: 400, perAttemptTimeoutMs: 12000 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "network error";
    log.error("yahoo", `chart fetch failed for ${sym}`, { error: msg });
    throw new ProviderError("yahoo", msg);
  }

  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        meta?: Record<string, unknown>;
        indicators?: { quote?: Array<Record<string, Array<number | null>>> };
      }>;
      error?: { description?: string };
    };
  };

  const result = json.chart?.result?.[0];
  if (!result) {
    const desc = json.chart?.error?.description ?? "empty chart result";
    log.warn("yahoo", `empty chart result for ${sym}`, { description: desc });
    throw new ProviderError("yahoo", desc);
  }

  const ts = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0] ?? {};
  const meta = result.meta ?? {};

  const bars: PriceBar[] = [];
  for (let i = 0; i < ts.length; i++) {
    const close = num(q.close?.[i]);
    if (close == null) continue;
    bars.push({
      date: istDayKey(new Date(ts[i] * 1000)),
      open: num(q.open?.[i]),
      high: num(q.high?.[i]),
      low: num(q.low?.[i]),
      close,
      volume: num(q.volume?.[i]),
    });
  }
  if (bars.length === 0) {
    log.warn("yahoo", `no usable bars for ${sym}`);
    throw new ProviderError("yahoo", "no usable bars");
  }

  const price = num(meta.regularMarketPrice) ?? bars[bars.length - 1].close;
  const previousClose =
    num(meta.chartPreviousClose) ??
    (bars.length >= 2 ? bars[bars.length - 2].close : null);
  const change = previousClose != null ? price - previousClose : null;
  const changePercent =
    previousClose != null && previousClose !== 0
      ? ((price - previousClose) / previousClose) * 100
      : null;

  log.debug("yahoo", `fetched ${bars.length} bars for ${sym}`, {
    price,
    currency: meta.currency,
  });

  return {
    bars,
    quote: {
      price,
      previousClose,
      change,
      changePercent,
      currency: typeof meta.currency === "string" ? meta.currency : "INR",
      marketTime:
        typeof meta.regularMarketTime === "number"
          ? new Date(meta.regularMarketTime * 1000)
          : null,
      longName: typeof meta.longName === "string" ? meta.longName : undefined,
      shortName: typeof meta.shortName === "string" ? meta.shortName : undefined,
    },
  };
}

export async function fetchYahooDaily(
  symbol: string,
  range = "3mo",
): Promise<{ bars: PriceBar[]; quote: QuoteData }> {
  const candidates = [symbol];
  if (symbol.endsWith(".NS")) {
    candidates.push(symbol.replace(/\.NS$/, ".BO"));
  }

  let lastErr: unknown = null;
  for (const cand of candidates) {
    try {
      return await fetchSingleYahoo(cand, range);
    } catch (e) {
      lastErr = e;
      if (e instanceof ProviderError && /HTTP 404/.test(e.message)) {
        continue;
      }
      throw e;
    }
  }
  throw (lastErr ?? new ProviderError("yahoo", "Failed to fetch stock chart"));
}
