"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { OverviewRow } from "@/lib/market";
import { fmtPct, fmtScore, relTime } from "@/lib/format";
import MoodBar from "@/components/MoodBar";
import { SentimentGlyph } from "@/components/SentimentTag";
import WatchStar from "@/components/WatchStar";
import {
  getWatchlistSync,
  isWatchlistLoading,
  loadWatchlist,
  subscribe,
} from "@/lib/watchlist-store";

type Filter = "all" | "watchlist" | "bullish" | "bearish";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "watchlist", label: "Watchlist" },
  { id: "bullish", label: "Bullish" },
  { id: "bearish", label: "Bearish" },
];

export default function MarketTable({
  rows,
  initialWatchlist,
}: {
  rows: OverviewRow[];
  initialWatchlist: string[];
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [watchlist, setWatchlist] = useState<Set<string>>(
    new Set(initialWatchlist),
  );
  const [loading, setLoading] = useState<boolean>(isWatchlistLoading());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const live = await loadWatchlist();
      if (!cancelled) {
        setWatchlist(live);
        setLoading(false);
      }
    })();
    const unsub = subscribe((s) => !cancelled && setWatchlist(new Set(s)));
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const filtered = useMemo(() => {
    switch (filter) {
      case "watchlist":
        return rows.filter((r) => watchlist.has(r.symbol));
      case "bullish":
        return rows.filter((r) => r.sentiment && r.sentiment.label === "bullish");
      case "bearish":
        return rows.filter((r) => r.sentiment && r.sentiment.label === "bearish");
      default:
        return rows;
    }
  }, [rows, filter, watchlist]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors ${
              filter === f.id
                ? "border-ink bg-ink text-paper"
                : "border-hairline bg-paper text-graphite hover:border-ink hover:text-ink"
            }`}
          >
            {f.label}
            {f.id === "watchlist" && (
              <span className="ml-1.5 opacity-70 tabular">
                {loading ? "—" : watchlist.size}
              </span>
            )}
          </button>
        ))}
        <span className="ml-auto hidden font-mono text-[10px] uppercase tracking-[0.15em] text-ash sm:block">
          {filtered.length} of {rows.length} symbols
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-dashed border-hairline px-6 py-10 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-graphite">
            {filter === "watchlist"
              ? "Watchlist is empty — star any stock to pin it here"
              : `No ${filter} stocks right now — that's a real reading, not an error`}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-ink">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-ink bg-smoke">
                <th className="w-8 px-2 py-2.5" aria-label="watchlist" />
                <th className="px-3 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite">Stock</th>
                <th className="px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite">Price ₹</th>
                <th className="px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite">1D Δ</th>
                <th className="px-3 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite">Mood today</th>
                <th className="hidden px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite md:table-cell">Score</th>
                <th className="hidden px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite lg:table-cell">7D avg</th>
                <th className="hidden px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite lg:table-cell">News 14D</th>
                <th className="hidden px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite md:table-cell">Updated</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.symbol} className="group border-b border-mist transition-colors last:border-b-0 hover:bg-smoke">
                  <td className="px-2 py-2.5 text-center">
                    <WatchStar
                      symbol={r.symbol}
                      initialActive={watchlist.has(r.symbol)}
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <Link href={`/stock/${encodeURIComponent(r.symbol)}`} className="block">
                      <span className="font-mono text-[13px] font-semibold tracking-wide">{r.ticker}</span>
                      <span className="ml-2 hidden text-xs text-graphite sm:inline">{r.shortName}</span>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.15em] text-ash">{r.sector}</span>
                    </Link>
                  </td>
                  <td className="tabular px-3 py-2.5 text-right font-mono text-[13px]">
                    {r.price != null ? (
                      <Link href={`/stock/${encodeURIComponent(r.symbol)}`} className="block">
                        {r.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </Link>
                    ) : (
                      <span className="text-[10px] uppercase tracking-[0.12em] text-ash">no data yet</span>
                    )}
                  </td>
                  <td className="tabular px-3 py-2.5 text-right font-mono text-[13px]">
                    {r.changePercent != null ? (
                      <span className="inline-flex items-center justify-end gap-1">
                        <SentimentGlyph label={r.changePercent >= 0 ? "bullish" : "bearish"} className="h-2 w-2" />
                        {fmtPct(r.changePercent)}
                      </span>
                    ) : (
                      <span className="text-ash">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <Link href={`/stock/${encodeURIComponent(r.symbol)}`} className="flex items-center gap-2">
                      <MoodBar score={r.sentiment?.score ?? null} compact />
                      {r.sentiment && (
                        <SentimentGlyph label={r.sentiment.label} className="h-2.5 w-2.5" />
                      )}
                    </Link>
                  </td>
                  <td className="tabular hidden px-3 py-2.5 text-right font-mono text-[13px] md:table-cell">
                    {r.sentiment ? fmtScore(r.sentiment.score) : <span className="text-ash">—</span>}
                  </td>
                  <td className="tabular hidden px-3 py-2.5 text-right font-mono text-[13px] lg:table-cell">
                    {r.weekScore != null ? fmtScore(r.weekScore) : <span className="text-ash">—</span>}
                  </td>
                  <td className="tabular hidden px-3 py-2.5 text-right font-mono text-[13px] lg:table-cell">
                    {r.newsCount14d > 0 ? r.newsCount14d : <span className="text-ash">0</span>}
                  </td>
                  <td className="hidden px-3 py-2.5 text-right font-mono text-[11px] text-graphite md:table-cell">
                    {r.quoteFetchedAt ? relTime(r.quoteFetchedAt) : <span className="text-ash">never</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
