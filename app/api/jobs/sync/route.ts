import { NextRequest } from "next/server";
import { syncCalendars } from "@/lib/calendar-sync";
import { runJob } from "@/lib/jobs";
import { syncStrengthCalendar } from "@/lib/strength-calendar";
import { syncHevy } from "@/lib/hevy/api";

export const maxDuration = 120;

export async function GET(req: NextRequest) {
  return runJob(req, "calendar-sync", async () => {
    const counts = await syncCalendars();
    const strength = await syncStrengthCalendar().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    const hevy = await syncHevy(2).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    return { ...counts, strength, hevy };
  });
}
