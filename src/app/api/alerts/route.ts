import { NextResponse } from "next/server";
import { getRecentAlerts } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const alerts = await getRecentAlerts(20);
    return NextResponse.json({ alerts });
  } catch (e) {
    console.error("[api/alerts] failed", e);
    return NextResponse.json({ error: "Unable to load alerts." }, { status: 500 });
  }
}
