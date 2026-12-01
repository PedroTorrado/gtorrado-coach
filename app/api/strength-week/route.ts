import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { saveWeekModes } from "@/lib/strength-plan";
import { mondayOf } from "@/lib/weeks";
import { syncStrengthCalendar } from "@/lib/strength-calendar";

const Date_ = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.object({ week: Date_, modes: z.record(Date_, z.enum(["gym", "home", "off"])) });

export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { week, modes } = p.data;
  const mon = mondayOf(londonDate());
  // This week or next only, and only that week's 7 days.
  if (mondayOf(week) !== week || (week !== mon && week !== addDays(mon, 7))) return NextResponse.json({ error: "week out of range" }, { status: 400 });
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  if (Object.keys(modes).some((d) => !days.includes(d))) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  await saveWeekModes(week, Object.fromEntries(days.map((d) => [d, modes[d] ?? "off"])));
  // Move the Google Calendar events to match, after the reply so the week re-plans straight away.
  after(() => syncStrengthCalendar().catch((e) => console.error("strength calendar", e)));
  return NextResponse.json({ ok: true });
}
