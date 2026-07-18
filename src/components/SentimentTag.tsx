/**
 * Sentiment expressed in pure black & white with shape distinction
 * (MRD §8): ▲ bullish / ▼ bearish / ● neutral. No color required.
 */
export function SentimentGlyph({ label, className = "" }: { label: string; className?: string }) {
  if (label === "bullish") {
    return (
      <svg viewBox="0 0 10 10" className={className} aria-hidden="true">
        <polygon points="5,1 9.5,9 0.5,9" fill="currentColor" />
      </svg>
    );
  }
  if (label === "bearish") {
    return (
      <svg viewBox="0 0 10 10" className={className} aria-hidden="true">
        <polygon points="0.5,1 9.5,1 5,9" fill="none" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 10 10" className={className} aria-hidden="true">
      <rect x="2.5" y="2.5" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export default function SentimentTag({
  label,
  size = "md",
}: {
  label: string;
  size?: "sm" | "md" | "lg";
}) {
  const pad =
    size === "lg"
      ? "gap-2 px-3 py-1.5 text-xs"
      : size === "sm"
        ? "gap-1 px-1.5 py-0.5 text-[9px]"
        : "gap-1.5 px-2 py-1 text-[10px]";
  const glyph = size === "lg" ? "h-3 w-3" : "h-2 w-2";
  return (
    <span
      className={`inline-flex items-center border border-ink font-mono uppercase tracking-[0.18em] ${pad} ${
        label === "bullish" ? "bg-ink text-paper" : "bg-paper text-ink"
      }`}
    >
      <SentimentGlyph label={label} className={glyph} />
      {label}
    </span>
  );
}
