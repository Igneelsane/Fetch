"use client";

/**
 * Tiny client-side pub/sub for watchlist changes.
 *
 * Problem: the dashboard has TWO consumers of watchlist state:
 *   1. The star toggle in every table row (writer)
 *   2. The "Your watchlist" sidebar card (reader)
 * Without a shared signal, the card never re-renders when a star is toggled.
 *
 * Solution: a single module-level Set + subscription list. When any WatchStar
 * successfully adds/removes a symbol, it calls `notify()` and every subscribed
 * component (sidebar card, market table filter) re-reads the count.
 *
 * Intentionally tiny — no state library needed for 2 subscribers.
 */

type Listener = (symbols: Set<string>) => void;

const listeners = new Set<Listener>();
let cache: Set<string> | null = null;
let loading = true;

export async function loadWatchlist(): Promise<Set<string>> {
  try {
    const res = await fetch("/api/watchlist");
    if (res.ok) {
      const data = (await res.json()) as { symbols: string[] };
      cache = new Set(data.symbols);
    } else {
      cache = cache ?? new Set();
    }
  } catch {
    cache = cache ?? new Set();
  } finally {
    loading = false;
  }
  notify();
  return cache;
}

export function getWatchlistSync(): Set<string> {
  return cache ?? new Set();
}

export function isWatchlistLoading(): boolean {
  return loading;
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notify(): void {
  const snap = new Set(cache ?? []);
  for (const l of listeners) l(snap);
}

export function optimisticToggle(symbol: string, nextActive: boolean): void {
  if (!cache) cache = new Set();
  if (nextActive) cache.add(symbol);
  else cache.delete(symbol);
  notify();
}
