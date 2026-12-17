import Link from "next/link";
import { getOverview, getRecentAlerts, getWatchlistExtras } from "@/lib/market";
import { readSessionId } from "@/lib/session";
import { getWatchlist } from "@/lib/watchlist";
import { relTime } from "@/lib/format";
import MarketTable from "@/components/MarketTable";
import TickerMarquee from "@/components/TickerMarquee";
import AlertsPanel from "@/components/AlertsPanel";
import AutoRefresh from "@/components/AutoRefresh";
import WatchlistCard from "@/components/WatchlistCard";
import { SentimentGlyph } from "@/components/SentimentTag";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [rows, alerts, sessionId] = await Promise.all([
    getOverview(),
    getRecentAlerts(8),
    readSessionId(),
  ]);
  const watchlist = sessionId ? await getWatchlist(sessionId) : [];
  const watchlistExtras = watchlist.length ? await getWatchlistExtras(watchlist) : [];

  const stale = rows.some((r) => r.stale);

  const scored = rows.filter((r) => r.sentiment != null);
  const bullish = scored.filter((r) => r.sentiment!.label === "bullish").length;
  const bearish = scored.filter((r) => r.sentiment!.label === "bearish").length;
  const neutral = scored.length - bullish - bearish;
  const totalArticles = rows.reduce((a, r) => a + r.newsCount14d, 0);
  const lastFetch =
    rows
      .map((r) => r.quoteFetchedAt)
      .filter((x): x is string => Boolean(x))
      .sort()
      .at(-1) ?? null;

  const stats = [
    { k: "Tracked", v: String(rows.length), sub: "Nifty 50 subset" },
    { k: "Bullish today", v: scored.length ? String(bullish) : "—", sub: "real headlines" },
    { k: "Bearish today", v: scored.length ? String(bearish) : "—", sub: "real headlines" },
    { k: "Neutral", v: scored.length ? String(neutral) : "—", sub: "no strong signal" },
    { k: "Headlines · 14D", v: totalArticles ? String(totalArticles) : "—", sub: "all scored & stored" },
    { k: "Last fetch", v: lastFetch ? relTime(lastFetch) : "never", sub: "live sources" },
  ];

  return (
    <div className="fade-up w-full min-w-0 max-w-full overflow-x-hidden">
      <TickerMarquee
        items={rows.map((r) => ({
          ticker: r.ticker,
          symbol: r.symbol,
          price: r.price,
          changePercent: r.changePercent,
          sentimentLabel: r.sentiment?.label ?? null,
        }))}
      />
      <AutoRefresh stale={stale} />

      {/* HERO */}
      <section className="border-b border-ink">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-graphite">
            NSE · sentiment intelligence · zero fabricated data
          </p>
          <h1 className="mt-4 font-sans text-5xl font-bold leading-[0.95] tracking-tight sm:text-7xl">
            The market mood,
            <br />
            <span className="text-outline">quantified.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-graphite">
            Real headlines and real prices, distilled into one honest signal per
            stock. When a source is down, we say so — nothing here is
            simulated, interpolated, or backfilled. Ever.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-px border border-ink bg-ink sm:grid-cols-3 lg:grid-cols-6">
            {stats.map((s) => (
              <div key={s.k} className="bg-paper px-4 py-4">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">{s.k}</p>
                <p className="tabular mt-1 font-mono text-2xl font-semibold">{s.v}</p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ash">{s.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MAIN GRID */}
      <section className="mx-auto max-w-7xl min-w-0 px-4 py-10 sm:px-6">
        <div className="grid min-w-0 gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="mb-5 flex items-baseline justify-between">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
                01 / Market overview
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-ash">
                mood = mean of today&apos;s real scored headlines
              </span>
            </div>
            <MarketTable rows={rows} initialWatchlist={watchlist} />

            <div className="mt-8 border border-mist bg-smoke/50 p-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-graphite">
              <span className="text-ink">How to read this:</span> ▲ bullish · ▽ bearish · □ neutral.
              Mood bar spans −1 to +1 across today&apos;s headlines. Click any row
              for the full price × sentiment chart and every source headline.
            </div>
          </div>

          <aside className="min-w-0 space-y-8">
            <div>
              <h2 className="mb-5 font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
                02 / Live alerts
              </h2>
              <AlertsPanel alerts={alerts} />
            </div>

            <WatchlistCard initialSymbols={watchlist} rows={[...rows, ...watchlistExtras]} />

            <div className="border border-mist p-4">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em]">
                Provenance, always
              </p>
              <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-graphite">
                <li className="flex gap-2">
                  <SentimentGlyph label="bullish" className="mt-1 h-2.5 w-2.5 shrink-0" />
                  Prices from Yahoo Finance chart API (NSE), stored with fetch timestamps.
                </li>
                <li className="flex gap-2">
                  <SentimentGlyph label="neutral" className="mt-1 h-2.5 w-2.5 shrink-0" />
                  Headlines from Google News RSS (India). Each links to its publisher.
                </li>
                <li className="flex gap-2">
                  <SentimentGlyph label="bearish" className="mt-1 h-2.5 w-2.5 shrink-0" />
                  Scores computed by a published finance lexicon — auditable, deterministic.
                </li>
              </ul>
              <Link
                href="/accuracy"
                className="mt-4 inline-block border-b border-ink font-mono text-[10px] uppercase tracking-[0.2em] hover:bg-ink hover:text-paper"
              >
                See the public accuracy ledger →
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
