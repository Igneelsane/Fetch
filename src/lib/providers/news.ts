import { XMLParser } from "fast-xml-parser";
import { scoreText, labelFor } from "@/lib/sentiment";
import type { CuratedStock } from "@/lib/stocks";
import { ProviderError } from "./yahoo";
import { reliableFetch } from "@/lib/retry";
import { log } from "@/lib/logger";
import { BUDGETS, checkAndConsume } from "@/lib/budget";

/**
 * Real news provider — Google News RSS (India edition).
 *
 * Reliability:
 *  - 3 attempts with exponential backoff
 *  - 12s hard timeout per attempt
 *  - Daily budget enforcement
 *  - Structured JSON logs on every failure
 */

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export interface RawNewsItem {
  title: string;
  url: string;
  source: string;
  excerpt: string | null;
  publishedAt: Date;
  provider: "google_rss";
  score: number;
  label: "bullish" | "bearish" | "neutral";
}

const BLOCKED_HOSTS = [
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "youtu.be",
  "reddit.com",
  "t.me",
  "linkedin.com",
  "threads.net",
  "quora.com",
];

const BLOCKED_SOURCE_NAMES = new Set([
  "facebook",
  "instagram",
  "twitter",
  "x",
  "youtube",
  "reddit",
  "telegram",
  "linkedin",
  "threads",
  "quora",
]);

/** Canonical title key for deduplicating syndicated / re-wrapped RSS headlines. */
export function normalizeHeadlineKey(title: string): string {
  const withoutPublisher = title.replace(/\s[-–—|]\s[^-–—|]{2,45}$/, "");
  return withoutPublisher
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isBlockedNewsSource(source: string, linkUrl?: string, sourceUrl?: string): boolean {
  const normalizedSource = source.trim().toLowerCase();
  if (BLOCKED_SOURCE_NAMES.has(normalizedSource)) return true;
  for (const candidate of [linkUrl, sourceUrl]) {
    if (!candidate) continue;
    try {
      const host = new URL(candidate).hostname.toLowerCase();
      if (BLOCKED_HOSTS.some((b) => host === b || host.endsWith(`.${b}`))) return true;
    } catch {
      /* ignore invalid URL */
    }
  }
  return false;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toItem(
  title: string,
  url: string,
  source: string,
  excerpt: string | null,
  publishedAt: Date,
): RawNewsItem | null {
  if (!title || !url || !Number.isFinite(publishedAt.getTime())) return null;
  const score = scoreText(title);
  return {
    title: title.trim(),
    url,
    source: source || "Unknown",
    excerpt,
    publishedAt,
    provider: "google_rss",
    score,
    label: labelFor(score),
  };
}

export async function fetchGoogleNews(stock: CuratedStock): Promise<RawNewsItem[]> {
  const budget = await checkAndConsume(BUDGETS.GOOGLE_RSS);
  if (!budget.ok) {
    log.warn("google_rss", `daily budget exhausted (${budget.used}/${budget.limit})`);
    throw new ProviderError("google_rss", `daily budget exhausted: ${budget.used}/${budget.limit}`);
  }

  const q = encodeURIComponent(`${stock.newsQuery} when:14d`);
  const url = `https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`;

  let res: Response;
  try {
    res = await reliableFetch(
      url,
      { headers: { "User-Agent": UA, Accept: "application/rss+xml, text/xml, */*" } },
      { maxAttempts: 3, initialDelayMs: 500, perAttemptTimeoutMs: 12000 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "network error";
    log.error("google_rss", `rss fetch failed for ${stock.symbol}`, { error: msg });
    throw new ProviderError("google_rss", msg);
  }

  const xml = await res.text();
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
  const doc = parser.parse(xml) as {
    rss?: {
      channel?: {
        item?:
          | Array<{
              title?: string;
              link?: string;
              pubDate?: string;
              source?: string | { "#text"?: string };
              description?: string;
            }>
          | {
              title?: string;
              link?: string;
              pubDate?: string;
              source?: string | { "#text"?: string };
              description?: string;
            };
      };
    };
  };

  let items = doc?.rss?.channel?.item ?? [];
  if (!Array.isArray(items)) items = [items];

  const out: RawNewsItem[] = [];
  for (const it of items.slice(0, 30)) {
    const title = typeof it.title === "string" ? it.title : "";
    const link = typeof it.link === "string" ? it.link : "";
    const pub = it.pubDate ? new Date(it.pubDate) : new Date(NaN);
    const srcObj = typeof it.source === "object" && it.source !== null
      ? (it.source as { "#text"?: string; "@_url"?: string })
      : undefined;
    const src =
      typeof it.source === "string"
        ? it.source
        : srcObj?.["#text"] ?? "Google News";
    if (isBlockedNewsSource(src, link, srcObj?.["@_url"])) continue;

    let excerpt = it.description ? stripHtml(it.description) : "";
    if (excerpt && title && excerpt.toLowerCase().startsWith(title.toLowerCase().slice(0, 40))) {
      excerpt = "";
    }
    const item = toItem(
      title,
      link,
      src,
      excerpt ? excerpt.slice(0, 240) : null,
      pub,
    );
    if (item) out.push(item);
  }

  // Deduplicate identical/syndicated headlines within the feed
  const seenKeys = new Set<string>();
  const deduped: RawNewsItem[] = [];
  for (const item of out) {
    const key = normalizeHeadlineKey(item.title);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(item);
  }

  log.debug("google_rss", `fetched ${deduped.length} items for ${stock.symbol}`);
  return deduped;
}
