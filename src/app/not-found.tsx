import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
      <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-ash">
        404 · Not found
      </p>
      <h1 className="mt-4 font-sans text-4xl font-bold tracking-tight sm:text-5xl">
        Symbol or page not found.
      </h1>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-graphite">
        We couldn&apos;t resolve that ticker on NSE/BSE or find the requested
        route. Search for any Indian stock above or head back to the market
        overview.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/"
          className="border border-ink bg-ink px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-paper transition-colors hover:bg-paper hover:text-ink"
        >
          Back to market →
        </Link>
        <Link
          href="/accuracy"
          className="border border-hairline px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-graphite transition-colors hover:border-ink hover:text-ink"
        >
          Accuracy ledger
        </Link>
      </div>
    </div>
  );
}
