import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { watchlistItems } from "@/db/schema";

export async function getWatchlist(sessionId: string): Promise<string[]> {
  const rows = await db
    .select({ symbol: watchlistItems.symbol })
    .from(watchlistItems)
    .where(eq(watchlistItems.sessionId, sessionId));
  return rows.map((r) => r.symbol);
}

export async function addToWatchlist(sessionId: string, symbol: string): Promise<void> {
  await db
    .insert(watchlistItems)
    .values({ sessionId, symbol })
    .onConflictDoNothing({ target: [watchlistItems.sessionId, watchlistItems.symbol] });
}

export async function removeFromWatchlist(sessionId: string, symbol: string): Promise<void> {
  await db
    .delete(watchlistItems)
    .where(and(eq(watchlistItems.sessionId, sessionId), eq(watchlistItems.symbol, symbol)));
}
