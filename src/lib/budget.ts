import { db } from "@/db";
import { meta } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { istDayKey } from "@/lib/format";

/**
 * Free-tier rate-limit budget tracker.
 *
 * Each upstream has a documented daily cap; before making a call we check the
 * budget and skip (with a clear log line) if exhausted — so we never hit a
 * hard 429 loop that wastes tokens or triggers provider-side blocks.
 *
 * All state is stored in Postgres so budgets survive cold starts and scale
 * across serverless instances.
 */

export interface Budget {
  /** e.g. "yahoo_chart", "google_rss", "av_news". */
  key: string;
  /** Maximum calls per 24h window. */
  dailyLimit: number;
  /** Window granularity. */
  window: "day";
}

const YAHOO_CHART: Budget = { key: "yahoo_chart", dailyLimit: 2000, window: "day" };
const GOOGLE_RSS: Budget = { key: "google_rss", dailyLimit: 1500, window: "day" };
const YAHOO_SEARCH: Budget = { key: "yahoo_search", dailyLimit: 1500, window: "day" };

export const BUDGETS = { YAHOO_CHART, GOOGLE_RSS, YAHOO_SEARCH } as const;

export async function checkAndConsume(budget: Budget): Promise<{ ok: boolean; used: number; limit: number }> {
  const windowKey = `${budget.key}:${istDayKey(new Date())}`;

  // Row-level safe increment via SQL — works across concurrent serverless invocations.
  const rows = await db
    .insert(meta)
    .values({ key: windowKey, value: { count: 1 }, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: meta.key,
      set: {
        value: sql`jsonb_set(${meta.value}, '{count}', to_jsonb(COALESCE((${meta.value}->>'count')::int, 0) + 1))`,
        updatedAt: new Date(),
      },
    })
    .returning({ value: meta.value });

  const used = (rows[0]?.value as { count?: number } | undefined)?.count ?? 1;
  return { ok: used <= budget.dailyLimit, used, limit: budget.dailyLimit };
}

export async function currentUsage(budget: Budget): Promise<{ used: number; limit: number }> {
  const windowKey = `${budget.key}:${istDayKey(new Date())}`;
  const rows = await db.select({ value: meta.value }).from(meta).where(eq(meta.key, windowKey)).limit(1);
  const used = (rows[0]?.value as { count?: number } | undefined)?.count ?? 0;
  return { used, limit: budget.dailyLimit };
}


