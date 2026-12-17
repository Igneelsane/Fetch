import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { reliableFetch } from "@/lib/retry";
import { log } from "@/lib/logger";
import { BUDGETS, checkAndConsume } from "@/lib/budget";
import { POPULAR_NSE_STOCKS } from "@/lib/popular-stocks";

export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const querySchema = z.string().min(1).max(50);

export interface SearchResult {
  symbol: string;
  ticker: string;
  shortName: string;
  exchange: "NSE" | "BSE";
}

function isBondOrFundCode(symbol: string): boolean {
  return /^(0[AP]|ISIN[0-9]|MF)/i.test(symbol);
}

function isValidIndianEquitySymbol(symbol: string): boolean {
  return /^[A-Z0-9&\-]{1,20}\.(NS|BO)$/i.test(symbol);
}

function relevanceScore(q: string, ticker: string, name: string): number {
  const ql = q.toLowerCase().trim();
  const tl = ticker.toLowerCase();
  const nl = name.toLowerCase();
  if (tl === ql) return 0;
  if (tl.startsWith(ql)) return 1;
  if (nl.startsWith(ql)) return 2;
  if (nl.includes(ql)) return 3;
  return 4;
}

export async function GET(req: NextRequest) {
  const rl = rateLimit(`search:${clientKey(req)}`, 30, 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ error: "Rate limit reached." }, { status: 429 });
  }

  const parsed = querySchema.safeParse(req.nextUrl.searchParams.get("q") || "");
  if (!parsed.success) {
    return NextResponse.json({ results: [] });
  }

  const q = parsed.data.trim().toLowerCase();
  const yahooResults: SearchResult[] = [];

  async function queryYahoo(term: string) {
    const budget = await checkAndConsume(BUDGETS.YAHOO_SEARCH);
    if (!budget.ok) {
      log.warn("yahoo_search", `daily budget exhausted (${budget.used}/${budget.limit})`);
      return;
    }
    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        term,
      )}&quotesCount=10&newsCount=0`;
      const res = await reliableFetch(
        url,
        { headers: { "User-Agent": UA, Accept: "application/json" } },
        { maxAttempts: 2, initialDelayMs: 300, perAttemptTimeoutMs: 8000 },
      );
      const json = (await res.json()) as {
        quotes?: Array<{
          symbol?: string;
          exchange?: string;
          quoteType?: string;
          shortname?: string;
          longname?: string;
        }>;
      };
      for (const quote of json.quotes ?? []) {
        if (!quote.symbol) continue;
        const sym = quote.symbol.toUpperCase();
        if (isBondOrFundCode(sym)) continue;
        // Only surface individual NSE/BSE equities — exclude ETFs, indices (^NSEI),
        // mutual funds, and non-.NS/.BO symbols that cannot be resolved on /stock/[symbol].
        if (String(quote.quoteType ?? "").toUpperCase() !== "EQUITY") continue;
        if (!isValidIndianEquitySymbol(sym)) continue;
        const isNSE = sym.endsWith(".NS");
        const ticker = sym.replace(/\.(NS|BO)$/, "");
        yahooResults.push({
          symbol: sym,
          ticker,
          shortName: quote.shortname || quote.longname || ticker,
          exchange: isNSE ? "NSE" : "BSE",
        });
      }
    } catch (e) {
      log.warn("yahoo_search", `query failed for "${term}"`, {
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  await queryYahoo(q);

  if (/^[a-z0-9]{1,3}$/i.test(q)) {
    await queryYahoo(`${q}.NS`);
  }

  const yahooMap = new Map<string, SearchResult>();
  for (const r of yahooResults) {
    if (!yahooMap.has(r.ticker) || r.exchange === "NSE") {
      yahooMap.set(r.ticker, r);
    }
  }

  const merged = Array.from(yahooMap.values());

  if (merged.length < 3) {
    const localMatches: SearchResult[] = [];
    for (const s of POPULAR_NSE_STOCKS) {
      const tl = s.ticker.toLowerCase();
      const nl = s.name.toLowerCase();
      const match = tl.startsWith(q) || nl.startsWith(q) || nl.includes(q);
      if (match && !yahooMap.has(s.ticker)) {
        localMatches.push({
          symbol: s.symbol,
          ticker: s.ticker,
          shortName: s.name,
          exchange: s.symbol.endsWith(".NS") ? "NSE" : "BSE",
        });
      }
    }
    merged.push(...localMatches);
  }

  merged.sort(
    (a, b) =>
      relevanceScore(q, a.ticker, a.shortName) -
      relevanceScore(q, b.ticker, b.shortName),
  );

  return NextResponse.json({ results: merged.slice(0, 8) });
}
