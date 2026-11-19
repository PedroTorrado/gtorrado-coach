import { NextResponse } from "next/server";
import { syncCalendars } from "@/lib/calendar-sync";

export const maxDuration = 120;

export async function POST() {
  try {
    return NextResponse.json({ ok: true, counts: await syncCalendars() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
