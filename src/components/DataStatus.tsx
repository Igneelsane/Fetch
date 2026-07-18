import { fmtDateTimeIST } from "@/lib/format";
import type { StockDiag } from "@/lib/market";

function Chip({ ok, label, detail }: { ok: boolean | null; label: string; detail?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.15em] ${
        ok === true
          ? "border-ink bg-ink text-paper"
          : ok === false
            ? "border-ink bg-paper text-ink"
            : "border-hairline bg-paper text-ash"
      }`}
      title={detail}
    >
      <span
        className={`h-1.5 w-1.5 ${
          ok === true ? "bg-paper" : ok === false ? "bg-ink" : "bg-hairline"
        }`}
      />
      {label}
      {detail ? ` · ${detail}` : ""}
    </span>
  );
}

/**
 * Honest data provenance panel: which real sources succeeded and when the next
 * fetch is allowed. If a source failed, it says so plainly.
 */
export default function DataStatus({ diag }: { diag: StockDiag | null }) {
  if (!diag) {
    return (
      <div className="border border-dashed border-hairline p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
          No fetch attempted yet — first real pull happens on refresh
        </p>
      </div>
    );
  }

  const p = diag.providers;
  return (
    <div className="border border-ink p-4">
      <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.22em]">
        Data provenance
      </p>
      <div className="flex flex-wrap gap-2">
        <Chip
          ok={p.yahoo ? p.yahoo.status === "ok" : null}
          label="Prices · Yahoo Finance"
          detail={p.yahoo?.status === "error" ? "failed" : undefined}
        />
        <Chip
          ok={p.google_rss ? p.google_rss.status === "ok" : null}
          label="News · Google News RSS"
          detail={p.google_rss?.status === "error" ? "failed" : p.google_rss?.detail}
        />
      </div>
      <dl className="mt-4 space-y-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-graphite">
        <div className="flex justify-between gap-4">
          <dt className="text-ash">Last attempt</dt>
          <dd>{diag.lastAttempt ? fmtDateTimeIST(diag.lastAttempt) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-ash">Last success</dt>
          <dd>{diag.lastSuccess ? fmtDateTimeIST(diag.lastSuccess) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-ash">Next auto-fetch after</dt>
          <dd>{diag.nextRefreshAfter ? fmtDateTimeIST(diag.nextRefreshAfter) : "—"}</dd>
        </div>
      </dl>
    </div>
  );
}
