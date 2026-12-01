import { after } from "next/server";
import { SeasonCalendar } from "@/components/season-calendar";
import { getSeason } from "@/lib/strength-plan";
import { syncStrengthCalendarIfDue } from "@/lib/strength-calendar";

export const dynamic = "force-dynamic";
// Room for the Google Calendar sync that runs after the page is sent.
export const maxDuration = 120;

export default async function SeasonPage() {
  const s = await getSeason();
  // Picks up sessions moved in Runna and keeps Google Calendar in line.
  after(() => syncStrengthCalendarIfDue());
  return <SeasonCalendar weeks={s.weeks} today={s.today} />;
}
