/**
 * A −1 … +1 sentiment scale rendered as 21 tick cells with a marker.
 * Pure grayscale; filled black half = direction, position = magnitude.
 */
export default function MoodBar({
  score,
  compact = false,
}: {
  score: number | null;
  compact?: boolean;
}) {
  const CELLS = 21;
  const CENTER = 10;

  if (score == null) {
    return (
      <div
        className={`flex items-center gap-[2px] ${compact ? "h-3" : "h-4"}`}
        title="No real sentiment data yet"
      >
        {Array.from({ length: CELLS }).map((_, i) => (
          <span
            key={i}
            className={`h-full w-[3px] ${i === CENTER ? "bg-graphite" : "bg-mist"}`}
          />
        ))}
      </div>
    );
  }

  const clamped = Math.max(-1, Math.min(1, score));
  const marker = Math.round(((clamped + 1) / 2) * (CELLS - 1));
  const fillFrom = Math.min(marker, CENTER);
  const fillTo = Math.max(marker, CENTER);

  return (
    <div
      className={`flex items-center gap-[2px] ${compact ? "h-3" : "h-4"}`}
      title={`Sentiment ${clamped >= 0 ? "+" : ""}${clamped.toFixed(2)}`}
    >
      {Array.from({ length: CELLS }).map((_, i) => {
        const inRange = i >= fillFrom && i <= fillTo;
        const isMarker = i === marker;
        return (
          <span
            key={i}
            className={`h-full w-[3px] ${
              isMarker ? "bg-ink" : inRange ? "bg-graphite" : i === CENTER ? "bg-ash" : "bg-mist"
            }`}
          />
        );
      })}
    </div>
  );
}
