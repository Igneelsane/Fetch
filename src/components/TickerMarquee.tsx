import { fmtPct } from "@/lib/format";
import { SentimentGlyph } from "@/components/SentimentTag";

export interface TapeItem {
  ticker: string;
  symbol: string;
  price: number | null;
  changePercent: number | null;
  sentimentLabel: string | null;
}

/**
 * The classic ticker marquee — every entry is a real stored quote.
 */
export default function TickerMarquee({ items }: { items: TapeItem[] }) {
  const strip = (keyPrefix: string) => (
    <div className="flex shrink-0 items-center" key={keyPrefix}>
      {items.map((it) => (
        <a
          key={`${keyPrefix}-${it.symbol}`}
          href={`/stock/${encodeURIComponent(it.symbol)}`}
          className="group flex items-center gap-2 border-r border-hairline px-4 py-2 font-mono text-[11px] tracking-wide hover:bg-smoke"
        >
          <span className="font-semibold">{it.ticker}</span>
          {it.price != null ? (
            <>
              <span className="tabular text-graphite">
                {it.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </span>
              <span
                className={`tabular ${
                  it.changePercent != null && it.changePercent < 0 ? "text-graphite" : "text-ink"
                }`}
              >
                {it.changePercent != null ? fmtPct(it.changePercent) : "—"}
              </span>
              {it.sentimentLabel && (
                <SentimentGlyph label={it.sentimentLabel} className="h-2 w-2 text-ink" />
              )}
            </>
          ) : (
            <span className="text-[9px] uppercase tracking-[0.2em] text-ash">awaiting fetch</span>
          )}
        </a>
      ))}
    </div>
  );

  return (
    <div className="relative w-full overflow-hidden border-b border-ink bg-paper">
      <div className="flex w-max animate-marquee">
        {strip("a")}
        {strip("b")}
      </div>
    </div>
  );
}
