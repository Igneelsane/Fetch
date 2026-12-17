import type { Metadata } from "next";
import { getAccuracy } from "@/lib/market";
import { fmtScore, fmtPct, fmtDateIST } from "@/lib/format";
import { SentimentGlyph } from "@/components/SentimentTag";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Accuracy ledger",
  description:
    "Public, transparent directional-accuracy tracking of FETCH's sentiment signal — computed only from real stored sentiment and real stored prices.",
};

export default async function AccuracyPage() {
  const report = await getAccuracy();
  const progress = Math.min(1, report.scoredPairs / report.minPairsToPublish);

  return (
    <div className="fade-up mx-auto max-w-7xl min-w-0 px-4 py-12 sm:px-6">
      <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-graphite">
        Trust is earned in public
      </p>
      <h1 className="mt-4 font-sans text-5xl font-bold leading-[0.95] tracking-tight sm:text-6xl">
        The accuracy
        <br />
        <span className="text-outline">ledger.</span>
      </h1>
      <p className="mt-6 max-w-2xl text-base leading-relaxed text-graphite">
        Every day, each stock&apos;s aggregate sentiment is compared against the
        next trading day&apos;s real price move. We publish the hit rate here —
        computed exclusively from stored real data, including the misses.
        No cherry-picking, no restating history.
      </p>

      {/* Honest data-span disclosure */}
      <div className="mt-6 max-w-2xl border border-ink bg-smoke/60 p-4">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-ink">
          What data this is actually built on
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-graphite">
          FETCH began storing sentiment only recently, and our free news source
          (Google News RSS) returns roughly the last 14 days of headlines. So
          this ledger currently reflects{" "}
          <span className="font-semibold text-ink">
            {report.sentimentDaysCovered} real day
            {report.sentimentDaysCovered === 1 ? "" : "s"} of sentiment history
          </span>
          {report.firstSentimentDate && report.lastSentimentDate ? (
            <>
              {" "}({fmtDateIST(report.firstSentimentDate)} →{" "}
              {fmtDateIST(report.lastSentimentDate)})
            </>
          ) : null}
          {" "}— not a long backtest. Price history goes back 90 days, but a
          pair only forms where we hold both real sentiment and real prices. The
          sample is small and the number will move as more genuine days
          accumulate. We show it anyway, honestly.
        </p>
      </div>

      {/* headline metric */}
      <section className="mt-12 grid gap-px border border-ink bg-ink md:grid-cols-3">
        <div className="bg-paper p-8">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
            Directional hit rate · {report.sentimentDaysCovered} real sentiment days
          </p>
          {report.hitRate != null ? (
            <p className="tabular mt-3 font-mono text-6xl font-semibold tracking-tight">
              {(report.hitRate * 100).toFixed(1)}
              <span className="text-2xl">%</span>
            </p>
          ) : (
            <div className="mt-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em]">
                Insufficient real data to publish
              </p>
              <div className="mt-3 h-2 w-full border border-ink">
                <div className="h-full bg-ink" style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="tabular mt-2 font-mono text-[10px] uppercase tracking-[0.15em] text-graphite">
                {report.scoredPairs}/{report.minPairsToPublish} qualified pairs collected
              </p>
            </div>
          )}
          <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-ash">
            A pair qualifies when sentiment is directional (|score| ≥ 0.12) and
            the next-day move is meaningful (≥ 0.05%).
          </p>
        </div>
        <div className="bg-paper p-8">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">Qualified pairs</p>
          <p className="tabular mt-3 font-mono text-6xl font-semibold tracking-tight">
            {report.scoredPairs}
          </p>
          <p className="tabular mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
            {report.hits} hits · {report.scoredPairs - report.hits} misses · {report.totalPairs} total day-pairs observed
          </p>
        </div>
        <div className="bg-paper p-8">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">Method, in one breath</p>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-[13px] leading-relaxed text-graphite">
            <li>Take a day&apos;s aggregate sentiment (mean of that day&apos;s real scored headlines).</li>
            <li>Compare its sign with the next trading day&apos;s real close-to-close move.</li>
            <li>Agree = hit. Disagree = miss. Neutral days are excluded, not hidden.</li>
          </ol>
        </div>
      </section>

      {/* per-symbol table */}
      <section className="mt-12">
        <h2 className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
          01 / Per stock
        </h2>
        <div className="overflow-x-auto border border-ink">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-ink bg-smoke">
                {["Stock", "Qualified pairs", "Hits", "Hit rate", "Verdict"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.perSymbol.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
                    No qualified pairs yet — the ledger fills as real data accumulates day by day.
                  </td>
                </tr>
              ) : (
                report.perSymbol
                  .sort((a, b) => b.pairs - a.pairs)
                  .map((r) => (
                    <tr key={r.symbol} className="border-b border-mist last:border-b-0 hover:bg-smoke">
                      <td className="px-4 py-2.5 font-mono text-[13px] font-semibold">{r.ticker}</td>
                      <td className="tabular px-4 py-2.5 font-mono text-[13px]">{r.pairs}</td>
                      <td className="tabular px-4 py-2.5 font-mono text-[13px]">{r.hits}</td>
                      <td className="tabular px-4 py-2.5 font-mono text-[13px]">
                        {r.rate != null ? `${(r.rate * 100).toFixed(0)}%` : "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.15em] text-graphite">
                        {r.rate == null ? "collecting" : r.rate >= 0.6 ? "directionally useful" : r.rate >= 0.45 ? "coin-flip zone" : "underperforming — published anyway"}
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* recent pairs */}
      <section className="mt-12">
        <h2 className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-[0.28em]">
          02 / Latest day-pairs, unedited
        </h2>
        <div className="overflow-x-auto border border-ink">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-ink bg-smoke">
                {["Day", "Stock", "Sentiment", "Headlines", "Close", "Next close", "Move", "Result"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-graphite">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.recentPairs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
                    Nothing to audit yet — check back after the first trading days with real data.
                  </td>
                </tr>
              ) : (
                report.recentPairs.map((p, i) => {
                  const qualified = Math.abs(p.score) >= 0.12 && Math.abs(p.changePct) >= 0.05;
                  return (
                    <tr key={`${p.symbol}-${p.date}-${i}`} className="border-b border-mist last:border-b-0 hover:bg-smoke">
                      <td className="px-4 py-2.5 font-mono text-[12px] text-graphite">{fmtDateIST(p.date)}</td>
                      <td className="px-4 py-2.5 font-mono text-[12px] font-semibold">{p.symbol.replace(/\.(NS|BO)$/, "")}</td>
                      <td className="tabular px-4 py-2.5 font-mono text-[12px]">
                        <span className="inline-flex items-center gap-1.5">
                          <SentimentGlyph label={p.score > 0.12 ? "bullish" : p.score < -0.12 ? "bearish" : "neutral"} className="h-2 w-2" />
                          {fmtScore(p.score)}
                        </span>
                      </td>
                      <td className="tabular px-4 py-2.5 font-mono text-[12px]">{p.articleCount}</td>
                      <td className="tabular px-4 py-2.5 font-mono text-[12px]">{p.closeOnDay.toLocaleString("en-IN", { maximumFractionDigits: 1 })}</td>
                      <td className="tabular px-4 py-2.5 font-mono text-[12px]">{p.nextClose.toLocaleString("en-IN", { maximumFractionDigits: 1 })}</td>
                      <td className="tabular px-4 py-2.5 font-mono text-[12px]">{fmtPct(p.changePct)}</td>
                      <td className="px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.15em]">
                        {!qualified ? (
                          <span className="text-ash">excluded</span>
                        ) : p.hit ? (
                          <span className="border border-ink bg-ink px-1.5 py-0.5 text-paper">hit</span>
                        ) : (
                          <span className="border border-ink px-1.5 py-0.5">miss</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* honesty box */}
      <section className="mt-12 grid gap-px border border-ink bg-ink md:grid-cols-2">
        <div className="bg-paper p-6">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em]">
            What this number is not
          </p>
          <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-graphite">
            <li>— Not a promise of future performance. Sentiment is context, not prophecy.</li>
            <li>— Not survivorship-cleaned. Poor stretches stay published.</li>
            <li>— Not backfilled. The window only covers days with genuinely stored data.</li>
          </ul>
        </div>
        <div className="bg-paper p-6">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em]">
            Model limitations, stated plainly
          </p>
          <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-graphite">
            <li>— Lexicon scoring can misread sarcasm, negation chains, and jargon.</li>
            <li>— Headline tone ≠ fundamentals. Markets can shrug off loud news.</li>
            <li>— Small samples swing wildly; the overall rate needs time to stabilise.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
