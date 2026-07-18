import { fmtScore } from "@/lib/format";
import SentimentTag from "@/components/SentimentTag";

/**
 * The headline sentiment readout: big honest number, shape-coded tag,
 * and the real bullish/neutral/bearish distribution behind it.
 */
export default function SentimentGauge({
  score,
  label,
  articleCount,
  bullishCount,
  bearishCount,
  neutralCount,
  sinceDate,
}: {
  score: number | null;
  label: string | null;
  articleCount: number;
  bullishCount: number;
  bearishCount: number;
  neutralCount: number;
  sinceDate: string | null;
}) {
  if (score == null || label == null) {
    return (
      <div className="border border-dashed border-hairline bg-smoke/40 p-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em]">
          No real sentiment yet
        </p>
        <p className="mt-2 text-sm leading-relaxed text-graphite">
          The first genuine fetch hasn&apos;t produced scored headlines for this
          stock. Hit refresh — the score appears only when real headlines exist.
        </p>
      </div>
    );
  }

  const total = Math.max(1, bullishCount + bearishCount + neutralCount);
  const bPct = (bullishCount / total) * 100;
  const nPct = (neutralCount / total) * 100;
  const sPct = (bearishCount / total) * 100;

  return (
    <div className="border border-ink p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-graphite">
            Aggregate sentiment · today
          </p>
          <p className="tabular mt-2 font-mono text-6xl font-semibold leading-none tracking-tight">
            {fmtScore(score)}
          </p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
            scale −1.00 bearish … +1.00 bullish
          </p>
        </div>
        <SentimentTag label={label} size="lg" />
      </div>

      <div className="mt-6">
        <div className="flex h-3 w-full overflow-hidden border border-ink">
          <div className="bg-ink" style={{ width: `${bPct}%` }} title={`Bullish ${bullishCount}`} />
          <div className="bg-hairline" style={{ width: `${nPct}%` }} title={`Neutral ${neutralCount}`} />
          <div className="bg-graphite" style={{ width: `${sPct}%` }} title={`Bearish ${bearishCount}`} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-graphite">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 bg-ink" /> Bullish {bullishCount}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 bg-hairline" /> Neutral {neutralCount}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 bg-graphite" /> Bearish {bearishCount}
          </span>
          <span className="ml-auto">
            {articleCount} real headline{articleCount === 1 ? "" : "s"} scored
          </span>
        </div>
      </div>

      {sinceDate && (
        <p className="mt-4 border-t border-mist pt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
          Earliest stored headline: {sinceDate}
        </p>
      )}
    </div>
  );
}
