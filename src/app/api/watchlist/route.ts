import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStock, isSupportedSymbol } from "@/lib/stocks";
import { resolveStockDynamic } from "@/lib/market";
import { addToWatchlist, getWatchlist, removeFromWatchlist } from "@/lib/watchlist";
import { ensureSessionId } from "@/lib/session";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  symbol: z
    .string()
    .max(25)
    .regex(/^[A-Z0-9.&-]+$/i)
    .refine((s) => isSupportedSymbol(s.toUpperCase()), { message: "unsupported symbol" }),
});

export async function GET() {
  try {
    const sessionId = await ensureSessionId();
    const symbols = await getWatchlist(sessionId);
    return NextResponse.json({ symbols });
  } catch (e) {
    console.error("[api/watchlist GET] failed", e);
    return NextResponse.json({ error: "Unable to load watchlist." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(`watchlist:${clientKey(req)}`, 60, 60 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ error: "Rate limit reached." }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Unsupported symbol." }, { status: 400 });
  }
  try {
    const resolved = await resolveStockDynamic(parsed.data.symbol.toUpperCase());
    if (!resolved) {
      return NextResponse.json({ error: "Unsupported symbol." }, { status: 400 });
    }
    const sessionId = await ensureSessionId();
    await addToWatchlist(sessionId, resolved.symbol);
    const symbols = await getWatchlist(sessionId);
    return NextResponse.json({ symbols });
  } catch (e) {
    console.error("[api/watchlist POST] failed", e);
    return NextResponse.json({ error: "Unable to update watchlist." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const rl = rateLimit(`watchlist:${clientKey(req)}`, 60, 60 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ error: "Rate limit reached." }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Unsupported symbol." }, { status: 400 });
  }
  try {
    const raw = parsed.data.symbol.toUpperCase();
    const canonical = getStock(raw)?.symbol ?? raw;
    const sessionId = await ensureSessionId();
    await removeFromWatchlist(sessionId, canonical);
    const symbols = await getWatchlist(sessionId);
    return NextResponse.json({ symbols });
  } catch (e) {
    console.error("[api/watchlist DELETE] failed", e);
    return NextResponse.json({ error: "Unable to update watchlist." }, { status: 500 });
  }
}
