import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStockDetail } from "@/lib/market";

export const dynamic = "force-dynamic";

const symbolSchema = z
  .string()
  .max(25)
  .regex(/^[A-Z0-9&\-.]+$/i);

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ symbol: string }> },
) {
  const parsed = symbolSchema.safeParse((await ctx.params).symbol);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid symbol format." }, { status: 400 });
  }
  try {
    const detail = await getStockDetail(parsed.data.toUpperCase());
    return NextResponse.json(detail);
  } catch (e) {
    console.error("[api/stocks/:symbol] failed", e);
    return NextResponse.json({ error: "Unable to load stock data." }, { status: 500 });
  }
}
