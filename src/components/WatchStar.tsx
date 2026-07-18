"use client";

import { useState } from "react";
import { optimisticToggle } from "@/lib/watchlist-store";

/**
 * Anonymous watchlist toggle.
 *
 * - Broadcasts every successful change to the shared watchlist store so the
 *   sidebar card and market table update instantly.
 * - Uses optimistic UI: state flips immediately, then reverts on network failure.
 * - Fill / unfill with a quick scale-pop animation on successful toggle.
 */
export default function WatchStar({
  symbol,
  initialActive,
  size = "md",
}: {
  symbol: string;
  initialActive: boolean;
  size?: "sm" | "md";
}) {
  const [active, setActive] = useState(initialActive);
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState(false);

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;

    const next = !active;
    setBusy(true);
    setActive(next);
    optimisticToggle(symbol, next); // instant sidebar / table update
    setPop(true);
    setTimeout(() => setPop(false), 220);

    try {
      const res = await fetch("/api/watchlist", {
        method: next ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol }),
      });
      if (!res.ok) {
        // roll back on server failure
        setActive(!next);
        optimisticToggle(symbol, !next);
      }
    } catch {
      setActive(!next);
      optimisticToggle(symbol, !next);
      console.warn("watchlist toggle failed for", symbol);
    } finally {
      setBusy(false);
    }
  }

  const dim = size === "sm" ? "h-3.5 w-3.5" : "h-4.5 w-4.5";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={active}
      aria-label={
        active
          ? `Remove ${symbol} from watchlist`
          : `Add ${symbol} to watchlist`
      }
      className={`group relative inline-flex items-center justify-center p-1 transition-opacity ${
        busy ? "opacity-40 cursor-wait" : "opacity-100"
      } ${pop ? "scale-125" : "scale-100"} transition-transform duration-200 ease-out`}
    >
      <svg viewBox="0 0 20 20" className={`${dim}`}>
        <polygon
          points="10,1.5 12.7,7 19,7.8 14.4,12.1 15.6,18.3 10,15.2 4.4,18.3 5.6,12.1 1,7.8 7.3,7"
          fill={active ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          className={`transition-colors duration-200 ${
            active ? "text-ink" : "text-ash group-hover:text-ink"
          }`}
        />
      </svg>
    </button>
  );
}
