"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RefreshButton({ symbol }: { symbol: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function run() {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/stocks/${encodeURIComponent(symbol)}/refresh`, { method: "POST" });
      if (res.status === 429) {
        setNote("Rate limit reached — try again later.");
      } else if (!res.ok) {
        setNote("Refresh failed — source may be down.");
      } else {
        const data = (await res.json()) as { errors?: string[] };
        if (data.errors && data.errors.length > 0) setNote("Partial refresh — a source failed.");
      }
    } catch {
      setNote("Network error.");
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="inline-flex items-center gap-2 border border-ink bg-ink px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-paper transition-colors hover:bg-paper hover:text-ink disabled:cursor-wait disabled:opacity-60"
      >
        <svg viewBox="0 0 16 16" className={`h-3 w-3 ${busy ? "spin-ring" : ""}`} fill="none">
          {busy ? (
            <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.6" strokeDasharray="28" strokeDashoffset="10" strokeLinecap="square" />
          ) : (
            <path
              d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65M13.5 2.5v2.75h-2.75"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="square"
            />
          )}
        </svg>
        {busy ? "Fetching live…" : "Refresh live data"}
      </button>
      {note && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-graphite">{note}</span>}
    </div>
  );
}
