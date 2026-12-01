import { NextResponse } from "next/server";
import { hevyKey, syncHevy } from "@/lib/hevy/api";

export const maxDuration = 60;

/** Settings → "Sync Hevy now": read the latest workouts from the Hevy API (read-only). */
export async function POST() {
  if (!hevyKey()) return NextResponse.json({ ok: false, error: "HEVY_API_KEY is not set in Vercel" }, { status: 400 });
  const r = await syncHevy(3).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  if (!r || "error" in r) return NextResponse.json({ ok: false, error: r && "error" in r ? r.error : "Hevy didn't answer" }, { status: 502 });
  return NextResponse.json({ ok: true, counts: { workouts: r.synced } });
}
