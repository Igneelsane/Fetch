import { NextRequest, NextResponse } from "next/server";
import { runScheduledRefresh } from "@/lib/market";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 minutes — enough for the full universe

/**
 * Scheduled refresh entrypoint.
 *
 * Triggered by:
 *   - Hosting-platform cron (Vercel / Render / Netlify) calling this endpoint with a bearer token
 *   - GitHub Actions workflow in .github/workflows/refresh.yml
 *
 * Protected by CRON_SECRET env var. If unset, the route is disabled (404) so it
 * can't be abused as an open refresh endpoint.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    log.warn("cron-refresh", "endpoint called but CRON_SECRET not configured");
    return NextResponse.json({ error: "Cron not configured." }, { status: 404 });
  }
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    log.warn("cron-refresh", "unauthorized request (bad bearer token)");
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const report = await runScheduledRefresh();
    return NextResponse.json(report);
  } catch (e) {
    log.error("cron-refresh", "run failed", {
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json({ error: "Run failed." }, { status: 500 });
  }
}
