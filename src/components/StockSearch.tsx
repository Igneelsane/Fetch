"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";

interface SearchResult {
  symbol: string;
  ticker: string;
  shortName: string;
  exchange: "NSE" | "BSE";
}

export default function StockSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setResults(data.results || []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function handleQueryChange(next: string) {
    setQuery(next);
    if (!next.trim()) {
      setResults([]);
      setLoading(false);
      setOpen(false);
    } else {
      setLoading(true);
      setOpen(true);
    }
  }

  function handleSelect(symbol: string) {
    setQuery("");
    setResults([]);
    setLoading(false);
    setOpen(false);
    router.push(`/stock/${encodeURIComponent(symbol)}`);
  }

  return (
    <div ref={containerRef} className="relative w-full max-w-[220px] sm:max-w-[280px]">
      <div className="relative flex items-center">
        <svg
          viewBox="0 0 20 20"
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 fill-none stroke-ash stroke-[1.8]"
        >
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="M12.5 12.5 L17 17" strokeLinecap="round" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder="Search NSE/BSE..."
          className="w-full border border-ash/40 bg-paper/10 py-1 pl-8 pr-6 font-mono text-[11px] text-paper placeholder-ash/70 transition-colors focus:border-paper focus:bg-paper/20 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => handleQueryChange("")}
            aria-label="Clear search"
            className="absolute right-2 text-xs text-ash hover:text-paper"
          >
            ✕
          </button>
        )}
      </div>

      {open && query.trim() && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto border border-ink bg-paper shadow-lg">
          {loading ? (
            <div className="px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-graphite">
              Searching NSE...
            </div>
          ) : results.length === 0 ? (
            <div className="px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-graphite">
              No matches found
            </div>
          ) : (
            <ul className="divide-y divide-mist">
              {results.map((s) => (
                <li key={s.symbol}>
                  <button
                    type="button"
                    onClick={() => handleSelect(s.symbol)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-smoke"
                  >
                    <div>
                      <span className="font-mono text-xs font-bold text-ink">{s.ticker}</span>
                      <span className="ml-2 text-xs text-graphite truncate inline-block max-w-[120px] align-bottom">{s.shortName}</span>
                    </div>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-ash">
                      {s.exchange}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
