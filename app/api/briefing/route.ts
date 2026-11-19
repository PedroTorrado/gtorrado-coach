import { NextResponse } from "next/server";
import { makeBriefing } from "@/lib/briefing";

export const maxDuration = 120;

/** "Send today's briefing now" from Settings (re-drafts it). */
export async function POST() {
  try {
    return NextResponse.json({ ok: true, result: await makeBriefing(true) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
