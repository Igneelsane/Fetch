"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getWatchlistSync,
  isWatchlistLoading,
  loadWatchlist,
  subscribe,
} from "@/lib/watchlist-store";
import { SentimentGlyph } from "@/components/SentimentTag";
import type { OverviewRow } from "@/lib/market";

/**
 * Live-updating "Your watchlist" sidebar card.
 *
 * Subscribes to the shared watchlist store so it re-renders instantly when any
 * star is toggled anywhere on the page — no stale server-rendered count.
 */
export default function WatchlistCard({
  initialSymbols,
  rows,
}: {
  initialSymbols: string[];
  rows: OverviewRow[];
}) {
  const [symbols, setSymbols] = useState<Set<string>>(new Set(initialSymbols));
  const [loading, setLoading] = useState<boolean>(isWatchlistLoading());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const live = await loadWatchlist();
      if (!cancelled) {
        setSymbols(live);
        setLoading(false);
      }
    })();
    const unsub = subscribe((s) => !cancelled && setSymbols(new Set(s)));
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const rowsBySymbol = new Map(rows.map((r) => [r.symbol, r]));
  const pinned = Array.from(symbols)
    .map((s) => rowsBySymbol.get(s))
    .filter((r): r is OverviewRow => Boolean(r));

  return (
    <div className="border border-ink p-4">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em]">
        Your watchlist
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-graphite">
        Star any stock to pin it here. Stored against an anonymous browser
        cookie — no account, no email, no personal data.
      </p>

      <div className="mt-4 flex items-baseline gap-2">
        <span className="tabular font-mono text-3xl font-semibold">
          {loading ? "—" : symbols.size}
        </span>
        <span className="font-mono text-[10px] font-normal uppercase tracking-[0.18em] text-ash">
          pinned
        </span>
      </div>

      {pinned.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-mist pt-4">
          {pinned.map((r) => (
            <li key={r.symbol}>
              <Link
                href={`/stock/${encodeURIComponent(r.symbol)}`}
                className="group flex items-center justify-between rounded-sm px-1 py-1 transition-colors hover:bg-smoke"
              >
                <span className="flex items-center gap-2">
                  {r.sentiment && (
                    <SentimentGlyph
                      label={r.sentiment.label}
                      className="h-2 w-2 text-ink"
                    />
                  )}
                  <span className="font-mono text-[12px] font-semibold">
                    {r.ticker}
                  </span>
                </span>
                <span className="tabular font-mono text-[11px] text-graphite">
                  {r.price != null
                    ? `₹${r.price.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
                    : "—"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
