import Link from "next/link";
import { relTime } from "@/lib/format";
import { SentimentGlyph } from "@/components/SentimentTag";

export interface AlertItem {
  id: number;
  symbol: string;
  kind: string;
  message: string;
  createdAt: string;
}

/**
 * Sharp-shift alerts (MRD §6.5) — in-app feed. Every entry was triggered by
 * real newly-fetched data crossing the published threshold (±0.30 day-over-day).
 */
export default function AlertsPanel({ alerts }: { alerts: AlertItem[] }) {
  return (
    <div className="border border-ink">
      <div className="flex items-center justify-between border-b border-ink bg-smoke px-4 py-2.5">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em]">
          Sentiment shift alerts
        </p>
        <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-ash">
          trigger |Δ| ≥ 0.30
        </span>
      </div>
      {alerts.length === 0 ? (
        <p className="px-4 py-8 text-center font-mono text-[10px] uppercase leading-relaxed tracking-[0.18em] text-ash">
          No sharp shifts detected yet.
          <br />
          When real data swings, it lands here.
        </p>
      ) : (
        <ol className="divide-y divide-mist">
          {alerts.map((a) => (
            <li key={a.id}>
              <Link
                href={`/stock/${encodeURIComponent(a.symbol)}`}
                className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-smoke"
              >
                <span className="mt-0.5 shrink-0">
                  <SentimentGlyph
                    label={a.kind === "SHIFT_UP" ? "bullish" : "bearish"}
                    className="h-2.5 w-2.5 text-ink"
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] leading-snug">{a.message}</span>
                  <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.15em] text-ash">
                    {relTime(a.createdAt)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
