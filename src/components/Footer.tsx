import Link from "next/link";

export default function Footer() {
  return (
    <footer className="border-t border-ink bg-paper">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3">
        <div>
          <p className="font-sans text-xl font-bold tracking-tight">FETCH</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-graphite">
            The market mood reader for Indian retail investors. Real headlines,
            real prices, one honest signal — never simulated, never backfilled.
          </p>
        </div>

        <div className="font-mono text-[11px] uppercase tracking-[0.15em] text-graphite">
          <p className="mb-3 text-ink">Live data sources</p>
          <ul className="space-y-2 normal-case tracking-normal">
            <li>Prices — Yahoo Finance chart API (NSE)</li>
            <li>Headlines — Google News RSS (India edition)</li>
            <li>
              <Link href="/accuracy" className="underline underline-offset-4 hover:text-ink">
                Scoring — published finance lexicon (accuracy ledger)
              </Link>
            </li>
          </ul>
        </div>

        <div className="font-mono text-[11px] uppercase tracking-[0.15em] text-graphite">
          <p className="mb-3 text-ink">The fine print</p>
          <ul className="space-y-2 normal-case tracking-normal">
            <li>Not investment advice. Sentiment is a signal, not a promise.</li>
            <li>Lexicon models can misread sarcasm & jargon — stated openly.</li>
            <li>Headlines link out to original publishers; nothing is republished.</li>
            <li>
              <Link href="/accuracy" className="underline underline-offset-4 hover:text-ink">
                Accuracy is tracked publicly from real stored data →
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-mist">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 font-mono text-[10px] uppercase tracking-[0.2em] text-ash sm:px-6">
          <span>FETCH — every number traceable to a real fetch</span>
          <span>NSE · IST · {new Date().getFullYear()}</span>
        </div>
      </div>
    </footer>
  );
}
