"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Quietly tops up stale symbols with real server-side fetches, then does a
 * SINGLE re-render once everything is stored. Runs at most once per 10
 * minutes per browser session — no repeated page refreshes.
 */

// Module-level so the guard survives client-side remounts/navigation.
let lastRunAt = 0;
let running = false;

const MIN_INTERVAL_MS = 10 * 60 * 1000;
const ROUNDS = 6; // 4 symbols per round → covers all curated + dynamic stocks

export default function AutoRefresh({ stale }: { stale: boolean }) {
  const router = useRouter();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!stale || running) return;
    const now = Date.now();
    if (now - lastRunAt < MIN_INTERVAL_MS) return;
    lastRunAt = now;
    running = true;
    let cancelled = false;

    (async () => {
      setWorking(true);
      let any = false;
      for (let round = 0; round < ROUNDS; round++) {
        try {
          const res = await fetch("/api/refresh", { method: "POST" });
          if (!res.ok) break;
          const data = (await res.json()) as { refreshed: string[] };
          if (data.refreshed.length > 0) any = true;
          else break; // nothing stale left
        } catch {
          break;
        }
      }
      if (!cancelled) {
        setWorking(false);
        running = false;
        if (any) router.refresh(); // one quiet re-render with the real data
      } else {
        running = false;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [stale, router]);

  if (!working) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 border border-ink bg-ink px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-paper shadow-none">
      <span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse-dot rounded-full bg-paper" />
      Fetching live market data — updates appear when done
    </div>
  );
}
