import { NextRequest } from "next/server";
import { makeBriefing } from "@/lib/briefing";
import { syncCalendars } from "@/lib/calendar-sync";
import { runJob } from "@/lib/jobs";

export const maxDuration = 120;

/** 06:30 London: refresh the calendars, then draft and push the briefing. */
export async function GET(req: NextRequest) {
  return runJob(req, "briefing", async () => {
    const calendars = await syncCalendars().catch((e) => ({ error: String(e) }));
    return { calendars, briefing: await makeBriefing(req.nextUrl.searchParams.get("force") === "1") };
  });
}
