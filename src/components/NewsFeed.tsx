import { fmtScore, relTime } from "@/lib/format";
import { SentimentGlyph } from "@/components/SentimentTag";
import EmptyState from "@/components/EmptyState";

export interface NewsFeedItem {
  id: number;
  title: string;
  url: string;
  source: string;
  excerpt: string | null;
  publishedAt: string;
  provider: string;
  score: number;
  label: string;
}

/**
 * Real headlines only. Each item links out to the original publisher;
 * at most a short real excerpt is shown — nothing is rewritten or summarized.
 */
export default function NewsFeed({ items }: { items: NewsFeedItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No real headlines fetched yet"
        body="When the next genuine fetch succeeds, scored headlines will appear here — each one traceable to its original publisher."
      />
    );
  }

  return (
    <ol className="divide-y divide-mist border border-ink">
      {items.map((n) => (
        <li key={n.id} className="group px-4 py-3.5 transition-colors hover:bg-smoke sm:px-5">
          <a href={n.url} target="_blank" rel="noopener noreferrer nofollow" className="block">
            <div className="flex items-start gap-3">
              <span className="mt-1 shrink-0" title={`${n.label} ${fmtScore(n.score)}`}>
                <SentimentGlyph label={n.label} className="h-2.5 w-2.5 text-ink" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium leading-snug group-hover:underline group-hover:underline-offset-4">
                  {n.title}
                </p>
                {n.excerpt && (
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-graphite">
                    {n.excerpt}
                  </p>
                )}
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
                  <span className="text-graphite">{n.source}</span>
                  <span>{relTime(n.publishedAt)}</span>
                  <span className="tabular">score {fmtScore(n.score)}</span>
                  <span className="inline-flex items-center gap-1 text-ink">
                    read original
                    <svg viewBox="0 0 10 10" className="h-2 w-2">
                      <path d="M1 9 L9 1 M3 1 h6 v6" fill="none" stroke="currentColor" strokeWidth="1.2" />
                    </svg>
                  </span>
                </p>
              </div>
            </div>
          </a>
        </li>
      ))}
    </ol>
  );
}
