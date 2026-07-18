import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { refreshStock } from "@/lib/market";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const symbolSchema = z
  .string()
  .max(25)
  .regex(/^[A-Z0-9&\-.]+$/i);

/** Manual single-symbol refresh (bypasses cooldown; strictly rate-limited). */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ symbol: string }> },
) {
  const parsed = symbolSchema.safeParse((await ctx.params).symbol);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid symbol format." }, { status: 400 });
  }
  const rl = rateLimit(`refresh-one:${clientKey(req)}`, 8, 60 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Rate limit reached. Try again later.", retryAfterSec: rl.retryAfterSec },
      { status: 429 },
    );
  }
  try {
    const result = await refreshStock(parsed.data.toUpperCase(), { force: true });
    return NextResponse.json(result);
  } catch (e) {
    console.error("[api/stocks/:symbol/refresh] failed", e);
    return NextResponse.json({ error: "Refresh failed." }, { status: 500 });
  }
}
