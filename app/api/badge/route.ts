import { NextResponse } from "next/server";
import { badgeCount } from "@/lib/badge";

export const dynamic = "force-dynamic";

/** The app-icon badge number (U8). */
export async function GET() {
  return NextResponse.json({ count: await badgeCount().catch(() => 0) }, { headers: { "cache-control": "no-store" } });
}
