import { NextResponse } from "next/server";
import { syncStrengthCalendar } from "@/lib/strength-calendar";

export const maxDuration = 300;

/** Settings → "Put my strength plan on Google Calendar now": runs the sync and says what happened. */
export async function POST() {
  try {
    const r = await syncStrengthCalendar();
    if ("skipped" in r) return NextResponse.json({ error: r.skipped }, { status: 400 });
    return NextResponse.json({ ok: true, counts: { added: r.created, updated: r.updated, removed: r.removed } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message.slice(0, 300) : String(e) }, { status: 500 });
  }
}
