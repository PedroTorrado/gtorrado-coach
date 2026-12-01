/** Life dashboard: sleep, HRV, resting HR, steps and stress over 4 weeks, upcoming trips, and rule-based notes. */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "../dates";
import { daySummaries, type DaySummary } from "../garmin";
import { byPriority, type Insight } from "../insights";
import { avg, round1, shortDate, weekdayShort } from "../weeks";

import { DEFAULT_TARGETS } from "../targets";

/** The sleep target lives in settings (lib/targets.ts); this is its default, for the Life chart. */
export const SLEEP_TARGET_H = DEFAULT_TARGETS.sleepH;

type Pt = { date: string; label: string; value: number | null };
export type LifeDash = {
  today: string;
  sleep: Pt[]; hrv: Pt[]; rhr: Pt[]; steps: Pt[]; stress: Pt[];
  hrvBand: [number, number] | null;
  s7: { sleep: number | null; hrv: number | null; rhr: number | null; steps: number | null };
  s28: { sleep: number | null; hrv: number | null; rhr: number | null; steps: number | null };
  trips: { title: string; startDate: string; endDate: string }[];
  notes: Insight[];
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function buildLife(today: string, days: DaySummary[], trips: LifeDash["trips"]): LifeDash {
  const last28 = days.filter((d) => d.date > addDays(today, -28) && d.date <= today);
  const series = (pick: (d: DaySummary) => number | null): Pt[] =>
    last28.map((d) => ({ date: d.date, label: shortDate(d.date), value: pick(d) }));
  const sleep = series((d) => num(d.sleep?.total_h));
  const hrv = series((d) => num(d.hrv?.last_night_avg_ms));
  const rhr = series((d) => num(d.daily?.resting_hr));
  // Today's steps are still counting, so step averages use complete days only.
  const steps = series((d) => (d.date === today ? null : num(d.daily?.steps)));
  const stress = series((d) => num(d.daily?.avg_stress));
  const t = last28[last28.length - 1];
  const lo = num(t?.hrv?.baseline_low_ms), hi = num(t?.hrv?.baseline_high_ms);
  const mean = (xs: Pt[], n: number) => { const v = avg(xs.slice(-n).map((p) => p.value)); return v === null ? null : round1(v); };
  const dash: LifeDash = {
    today, sleep, hrv, rhr, steps, stress,
    hrvBand: lo !== null && hi !== null ? [lo, hi] : null,
    s7: { sleep: mean(sleep, 7), hrv: mean(hrv, 7), rhr: mean(rhr, 7), steps: mean(steps, 8) },
    s28: { sleep: mean(sleep, 28), hrv: mean(hrv, 28), rhr: mean(rhr, 28), steps: mean(steps, 28) },
    trips, notes: [],
  };
  dash.notes = lifeNotes(dash);
  return dash;
}

export function lifeNotes(d: LifeDash): Insight[] {
  const out: Insight[] = [];
  if (d.s7.sleep !== null) {
    const debt = round1((SLEEP_TARGET_H - d.s7.sleep) * 7);
    if (d.s7.sleep < 6.5) out.push({ code: "life-sleep-low", level: "act", text: `Averaging ${d.s7.sleep} h of sleep over the last 7 nights, ${debt} h less over the week than ${SLEEP_TARGET_H} h a night would give. Sleep is when the training turns into fitness: aim for lights out 30 min earlier for the next few nights.` });
    else if (d.s7.sleep < SLEEP_TARGET_H - 0.2) out.push({ code: "life-sleep-short", level: "watch", text: `Averaging ${d.s7.sleep} h of sleep over the last 7 nights (target ${SLEEP_TARGET_H} h). Protect the nights before the long run and quality days.` });
    else out.push({ code: "life-sleep-ok", level: "good", text: `Sleeping ${d.s7.sleep} h a night over the last 7 nights.` });
  }
  if (d.s7.hrv !== null && d.s28.hrv !== null) {
    const diff = round1(d.s7.hrv - d.s28.hrv);
    const below = d.hrvBand && d.s7.hrv < d.hrvBand[0];
    if (below) out.push({ code: "life-hrv-low", level: "watch", text: `HRV 7-day average (${d.s7.hrv} ms) is below your normal range (${d.hrvBand![0]}-${d.hrvBand![1]}). Ease off if it stays there with poor sleep or a higher resting HR.` });
    else if (Math.abs(diff) >= 3) out.push({ code: "life-hrv-trend", level: diff > 0 ? "good" : "info", text: `HRV 7-day average ${d.s7.hrv} ms, ${diff > 0 ? "up" : "down"} ${Math.abs(diff)} on the 4-week average.` });
    else out.push({ code: "life-hrv-steady", level: "good", text: `HRV steady at ${d.s7.hrv} ms (4-week average ${d.s28.hrv}).` });
  }
  if (d.s7.rhr !== null && d.s28.rhr !== null && d.s7.rhr - d.s28.rhr >= 2) {
    out.push({ code: "life-rhr-up", level: "watch", text: `Resting HR ${d.s7.rhr} this week vs ${d.s28.rhr} over 4 weeks. Often fatigue, alcohol, heat or a cold coming on.` });
  }
  if (d.s7.steps !== null) {
    out.push({ code: "life-steps", level: "info", text: `${Math.round(d.s7.steps).toLocaleString("en-GB")} steps a day this week${d.s28.steps !== null ? ` (4-week average ${Math.round(d.s28.steps).toLocaleString("en-GB")})` : ""}.` });
  }
  for (const trip of d.trips.slice(0, 2)) {
    const daysAway = Math.round((Date.parse(trip.startDate) - Date.parse(d.today)) / 86_400_000);
    out.push({ code: `life-trip-${trip.startDate}`, level: daysAway <= 7 ? "watch" : "info", text: `${trip.title} from ${weekdayShort(trip.startDate)} ${shortDate(trip.startDate)}${trip.endDate !== trip.startDate ? ` to ${shortDate(trip.endDate)}` : ""}. Plan where the runs fit, pack kit, and keep sleep regular around the flights.` });
  }
  return byPriority(out);
}

export async function getLife(today = londonDate()): Promise<LifeDash> {
  const [days, trips] = await Promise.all([
    daySummaries(addDays(today, -28), today).catch(() => [] as DaySummary[]),
    db().select({ title: schema.calendarEvents.title, startDate: schema.calendarEvents.startDate, endDate: schema.calendarEvents.endDate })
      .from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.calendar, "travel"), gte(schema.calendarEvents.endDate, today), lte(schema.calendarEvents.startDate, addDays(today, 30))))
      .orderBy(asc(schema.calendarEvents.startDate)),
  ]);
  return buildLife(today, days, trips);
}
