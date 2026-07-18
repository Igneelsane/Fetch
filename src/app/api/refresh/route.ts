import { NextRequest, NextResponse } from "next/server";
import { runScheduledRefresh } from "@/lib/market";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * On-demand batch refresh of stale symbols.
 *
 * Used by the AutoRefresh client component to warm a cold database on first
 * visit. Rate-limited per client; actual per-symbol cooldowns in Postgres
 * bound the upstream calls regardless of who calls this.
 */
export async function POST(req: NextRequest) {
  const rl = rateLimit(`refresh:${clientKey(req)}`, 12, 60 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Rate limit reached. Try again later.", retryAfterSec: rl.retryAfterSec },
      { status: 429 },
    );
  }
  try {
    const report = await runScheduledRefresh({ batchSize: 4 });
    return NextResponse.json({
      refreshed: report.refreshed,
      skipped: report.skipped,
      errors: report.errors.map((e) => `${e.symbol}: ${e.error}`),
    });
  } catch (e) {
    console.error("[api/refresh] failed", e);
    return NextResponse.json({ error: "Refresh failed." }, { status: 500 });
  }
}
