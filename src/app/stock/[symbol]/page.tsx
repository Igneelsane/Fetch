import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStock } from "@/lib/stocks";
import { getStockDetail, refreshStock, resolveStockDynamic } from "@/lib/market";
import { readSessionId } from "@/lib/session";
import { getWatchlist } from "@/lib/watchlist";
import { fmtINR, fmtPct, fmtScore, fmtDateTimeIST, relTime } from "@/lib/format";
import { SentimentGlyph } from "@/components/SentimentTag";
import SentimentGauge from "@/components/SentimentGauge";
import StaleBadge from "@/components/StaleBadge";
import OverlayChart from "@/components/OverlayChart";
import NewsFeed from "@/components/NewsFeed";
import DataStatus from "@/components/DataStatus";
import RefreshButton from "@/components/RefreshButton";
import WatchStar from "@/components/WatchStar";
import EmptyState from "@/components/EmptyState";

export const dynamic = "force-dynamic";

const STALE_MS = 30 * 60 * 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Params = { params: Promise<{ symbol: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const symbol = (await params).symbol.toUpperCase();
  const stock = await resolveStockDynamic(symbol);
  return { title: stock ? `${stock.shortName} (${stock.ticker}) sentiment` : "Stock" };
}

export default async function StockPage({ params }: Params) {
  const rawSymbol = (await params).symbol.toUpperCase();
  const stock = await resolveStockDynamic(rawSymbol);
  if (!stock) notFound();

  let detail = await getStockDetail(rawSymbol);

  // Stale or never fetched → do a real fetch now
  const quoteAge = detail.quote
    ? Date.now() - new Date(detail.quote.fetchedAt).getTime()
    : Infinity;
  if (quoteAge > STALE_MS) {
    await Promise.race([refreshStock(rawSymbol), sleep(12000)]);
    detail = await getStockDetail(rawSymbol);
  }

  const sessionId = await readSessionId();
  const watchlist = sessionId ? await getWatchlist(sessionId) : [];

  const q = detail.quote;
  const latestSnap = detail.snapshots.at(-1) ?? null;
  const earliestSnapDate = detail.snapshots[0]?.date ?? null;
  const bullish7d = detail.snapshots.slice(-7).reduce((a, s) => a + s.bullishCount, 0);
  const bearish7d = detail.snapshots.slice(-7).reduce((a, s) => a + s.bearishCount, 0);
  const neutral7d = detail.snapshots.slice(-7).reduce((a, s) => a + s.neutralCount, 0);
  const articles7d = detail.snapshots.slice(-7).reduce((a, s) => a + s.articleCount, 0);

  return (
    <div className="fade-up mx-auto max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {/* breadcrumb */}
      <nav className="mb-6 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
        <Link href="/" className="hover:text-ink">Market</Link>
        <span>/</span>
        <span className="text-ink">{stock.ticker}</span>
      </nav>

      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-3xl font-semibold tracking-tight sm:text-4xl">
              {stock.ticker}
            </h1>
            <WatchStar symbol={stock.symbol} initialActive={watchlist.includes(stock.symbol)} />
            <span className="border border-hairline px-2 py-1 font-mono text-[9px] uppercase tracking-[0.18em] text-graphite">
              {stock.sector}
            </span>
            <StaleBadge stale={detail.stale} size="md" />
          </div>
          <p className="mt-1 text-sm text-graphite">{stock.name}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <RefreshButton symbol={stock.symbol} />
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ash">
            {q ? `prices fetched ${relTime(q.fetchedAt)}` : "never fetched — hit refresh"}
          </p>
        </div>
      </div>

      {/* price hero */}
      <section className="grid gap-px border-b border-ink bg-ink sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="bg-paper px-4 py-6 sm:px-0 sm:py-6">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">Last traded price</p>
          {q ? (
            <>
              <p className="tabular mt-1 font-mono text-5xl font-semibold tracking-tight">
                {fmtINR(q.price)}
              </p>
              <p className="tabular mt-2 flex items-center gap-2 font-mono text-sm">
                <SentimentGlyph label={(q.change ?? 0) >= 0 ? "bullish" : "bearish"} className="h-2.5 w-2.5" />
                {q.change != null ? fmtScore(q.change) : "—"} ({q.changePercent != null ? fmtPct(q.changePercent) : "—"})
                <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-ash">1D</span>
              </p>
            </>
          ) : (
            <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-ash">
              No real quote stored yet
            </p>
          )}
        </div>
        {[
          { k: "Previous close", v: q?.previousClose != null ? fmtINR(q.previousClose) : "—" },
          { k: "Session (IST)", v: q?.marketTime ? fmtDateTimeIST(q.marketTime) : "—" },
          { k: "Headlines · 7D", v: articles7d ? String(articles7d) : "0" },
        ].map((s) => (
          <div key={s.k} className="bg-paper px-4 py-6">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">{s.k}</p>
            <p className="tabular mt-1 font-mono text-lg font-medium">{s.v}</p>
          </div>
        ))}
      </section>

      {/* chart + gauge */}
      <section className="mt-10 grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
              Price × sentiment
            </h2>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.15em] text-ash sm:block">
              both series from real stored data
            </span>
          </div>
          {detail.bars.length >= 2 ? (
            <OverlayChart bars={detail.bars} snapshots={detail.snapshots} />
          ) : (
            <EmptyState
              title="Price history not fetched yet"
              body="The chart draws itself only from real stored daily bars. Trigger a refresh to pull the genuine series from the source."
            >
              <RefreshButton symbol={stock.symbol} />
            </EmptyState>
          )}

          <div className="mt-8">
            <h2 className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
              Real headlines · {detail.news.length}
            </h2>
            <NewsFeed items={detail.news} />
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
              Headlines link to original publishers. Excerpts are verbatim; nothing is rewritten.
            </p>
          </div>
        </div>

        <aside className="min-w-0 space-y-8">
          <div>
            <h2 className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
              The signal
            </h2>
            <SentimentGauge
              score={latestSnap?.score ?? null}
              label={latestSnap ? (latestSnap.score > 0.12 ? "bullish" : latestSnap.score < -0.12 ? "bearish" : "neutral") : null}
              articleCount={latestSnap?.articleCount ?? 0}
              bullishCount={bullish7d}
              bearishCount={bearish7d}
              neutralCount={neutral7d}
              sinceDate={earliestSnapDate}
            />
          </div>

          <div>
            <h2 className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
              Provenance
            </h2>
            <DataStatus diag={detail.diag} />
          </div>

          <div className="border border-mist bg-smoke/50 p-4 text-[13px] leading-relaxed text-graphite">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-ink">
              Known limitation
            </p>
            <p className="mt-2">
              Lexicon sentiment can misread sarcasm and complex financial
              jargon. We publish directional accuracy openly on the{" "}
              <Link href="/accuracy" className="underline underline-offset-4 hover:text-ink">
                accuracy ledger
              </Link>{" "}
              — including when the model is wrong.
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}
