/**
 * Honest "data may be stale" indicator.
 *
 * Only shown when the last successful fetch is older than the cooldown window.
 * Never hidden or suppressed — this is exactly the graceful degradation
 * called out in the reliability requirements.
 */
export default function StaleBadge({
  stale,
  size = "sm",
}: {
  stale: boolean;
  size?: "sm" | "md";
}) {
  if (!stale) return null;
  const cls =
    size === "md"
      ? "px-2.5 py-1 text-[10px]"
      : "px-1.5 py-0.5 text-[9px]";
  return (
    <span
      className={`inline-flex items-center gap-1 border border-ink bg-paper font-mono uppercase tracking-[0.18em] text-ink ${cls}`}
      title="Last successful fetch is older than the scheduled refresh window. Data will update automatically on the next cron run, or you can refresh manually."
    >
      <span className="h-1.5 w-1.5 animate-pulse-dot bg-ink" />
      Data may be stale
    </span>
  );
}
