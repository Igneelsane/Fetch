import { NextResponse } from "next/server";
import { getOverview } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await getOverview();
    return NextResponse.json({ stocks: rows });
  } catch (e) {
    console.error("[api/stocks] failed", e);
    return NextResponse.json({ error: "Unable to load market data." }, { status: 500 });
  }
}
