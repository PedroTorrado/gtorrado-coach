import { NextRequest } from "next/server";
import { syncCalendars } from "@/lib/calendar-sync";
import { runJob } from "@/lib/jobs";

export const maxDuration = 120;

export async function GET(req: NextRequest) {
  return runJob(req, "calendar-sync", () => syncCalendars());
}
