import { range } from "@/lib/nutrition";
/** Everything the Today tab, the morning briefing and the coach's daily context need. */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, daysBetween, londonDate, planWeek, RACES, weekday } from "./dates";
import { computeFlags, type Flag } from "./flags";
import { activities, daySummaries, lastSync, type ActivitySummary, type DaySummary } from "./garmin";
import { dayType, targets } from "./nutrition";
import { describe, isQuality } from "./runna";

export type Baseline = { now: number | null; avg7: number | null; avg28: number | null };

export type TodayData = {
  date: string;
  weekday: string;
  planWeek: number;
  races: { name: string; date: string; daysToGo: number }[];
  readiness: {
    sleepH: number | null; sleepScore: number | null; hrv: Baseline; hrvStatus: string | null;
    hrvBaselineLow: number | null; hrvBaselineHigh: number | null;
    rhr: Baseline; bodyBatteryWake: number | null; readinessScore: number | null; readinessLevel: string | null;
    recoveryTimeH: number | null; acwr: number | null; vo2max: number | null; weightKg: number | null; steps: number | null;
  } | null;
  runs: { title: string; kind: string; summary: string; distanceKm: number | null; easyPaceLimit: string | null; completed: boolean; actual: unknown; segments: unknown }[];
  strength: { title: string; description: string | null }[];
  otherEvents: { calendar: string; title: string; start: string | null; location: string | null }[];
  nutrition: ReturnType<typeof targets>;
  flags: Flag[];
  todaysActivities: ActivitySummary[];
  garminSyncedAt: string | null;
  briefing: { text: string; flags: string[] } | null;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const mean = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};

function baseline(days: DaySummary[], pick: (d: DaySummary) => number | null): Baseline {
  return { now: pick(days[days.length - 1]), avg7: mean(days.slice(-7).map(pick)), avg28: mean(days.slice(-28).map(pick)) };
}

export async function getToday(date = londonDate()): Promise<TodayData> {
  const d = db();
  const tomorrow = addDays(date, 1);
  const [days, sessions, events, acts, sync, brief] = await Promise.all([
    daySummaries(addDays(date, -30), date).catch(() => [] as DaySummary[]),
    d.select().from(schema.runnaSessions).where(and(gte(schema.runnaSessions.date, date), lte(schema.runnaSessions.date, tomorrow))).orderBy(asc(schema.runnaSessions.date)),
    d.select().from(schema.calendarEvents).where(and(lte(schema.calendarEvents.startDate, date), gte(schema.calendarEvents.endDate, date))),
    activities(date, date).catch(() => [] as ActivitySummary[]),
    lastSync().catch(() => ({ lastSyncUtc: null, lastError: null })),
    d.select().from(schema.briefings).where(eq(schema.briefings.date, date)),
  ]);

  const todayRuns = sessions.filter((s) => s.date === date && s.kind !== "stretch");
  const tomorrowKinds = sessions.filter((s) => s.date === tomorrow).map((s) => s.kind);
  const strength = events.filter((e) => e.calendar === "strength");
  const t = days.find((x) => x.date === date) ?? null;
  const weight = [...days].reverse().map((x) => num(x.body?.weight_kg)).find((w) => w !== null) ?? 75;

  const flags = computeFlags(days.filter((x) => x.date <= date), {
    quality: todayRuns.some((s) => isQuality(s.kind)),
    strength: strength[0]?.title ?? null,
  });

  return {
    date,
    weekday: weekday(date),
    planWeek: planWeek(date),
    races: RACES.filter((r) => r.date >= date).map((r) => ({ name: r.name, date: r.date, daysToGo: daysBetween(date, r.date) })),
    readiness: t ? {
      sleepH: num(t.sleep?.total_h), sleepScore: num(t.sleep?.score),
      hrv: baseline(days, (x) => num(x.hrv?.last_night_avg_ms)), hrvStatus: (t.hrv?.status as string) ?? null,
      hrvBaselineLow: num(t.hrv?.baseline_low_ms), hrvBaselineHigh: num(t.hrv?.baseline_high_ms),
      rhr: baseline(days, (x) => num(x.daily?.resting_hr)),
      bodyBatteryWake: num(t.daily?.body_battery_at_wake),
      readinessScore: num(t.training_readiness?.score), readinessLevel: (t.training_readiness?.level as string) ?? null,
      recoveryTimeH: num(t.training_readiness?.recovery_time_h), acwr: num(t.training?.acwr_ratio),
      vo2max: num(t.training?.vo2max_running), weightKg: num(t.body?.weight_kg), steps: num(t.daily?.steps),
    } : null,
    runs: todayRuns.map((s) => ({
      title: s.title, kind: s.kind, summary: describe(s), distanceKm: s.distanceKm, easyPaceLimit: s.easyPaceLimit,
      completed: s.completed, actual: s.actual, segments: s.segments,
    })),
    strength: strength.map((e) => ({ title: e.title, description: e.description })),
    otherEvents: events.filter((e) => e.calendar === "primary" || e.calendar === "travel").map((e) => ({
      calendar: e.calendar, title: e.title, start: e.startAt ? e.startAt.toISOString() : null, location: e.location,
    })),
    nutrition: targets(dayType(todayRuns.map((s) => s.kind), tomorrowKinds), weight),
    flags,
    todaysActivities: acts,
    garminSyncedAt: sync.lastSyncUtc,
    briefing: brief[0] ? { text: brief[0].text, flags: brief[0].flags } : null,
  };
}

/** Compact text version for the coach's per-turn context and the briefing prompt. */
export function todayAsText(t: TodayData): string {
  const r = t.readiness;
  const lines = [
    `Today: ${t.weekday} ${t.date}, Runna plan week ${t.planWeek} of 26. ${t.races.map((x) => `${x.name} in ${x.daysToGo} days`).join("; ")}.`,
    r ? `Last night: sleep ${r.sleepH ?? "?"} h (score ${r.sleepScore ?? "?"}); HRV ${r.hrv.now ?? "?"} ms (${r.hrvStatus ?? "?"}, baseline ${r.hrvBaselineLow ?? "?"}-${r.hrvBaselineHigh ?? "?"}, 7d ${r.hrv.avg7 ?? "?"}, 28d ${r.hrv.avg28 ?? "?"}); RHR ${r.rhr.now ?? "?"} (7d ${r.rhr.avg7 ?? "?"}, 28d ${r.rhr.avg28 ?? "?"}); Body Battery at wake ${r.bodyBatteryWake ?? "?"}; readiness ${r.readinessScore ?? "?"} ${r.readinessLevel ?? ""}, recovery time ${r.recoveryTimeH ?? "?"} h; ACWR ${r.acwr ?? "?"}; VO2 max ${r.vo2max ?? "?"}.`
      : "No Garmin data for today yet.",
    t.runs.length ? `Runna today: ${t.runs.map((x) => `${x.title} [${x.kind}] ${x.summary}${x.completed ? " (done)" : ""}`).join("; ")}.` : "No Runna run today.",
    t.strength.length ? `Strength plan today: ${t.strength.map((s) => s.title).join("; ")}.` : "No gym session planned today.",
    t.otherEvents.length ? `Calendar: ${t.otherEvents.map((e) => `${e.title}${e.start ? ` at ${new Date(e.start).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })}` : ""}`).join("; ")}.` : "",
    `Nutrition day type: ${t.nutrition.label}, carbs ${range(t.nutrition.carbsG)} g, protein ${t.nutrition.proteinG.join("-")} g in ${t.nutrition.proteinHits} hits.`,
    t.flags.length ? `Flags: ${t.flags.map((f) => f.text).join(" ")}` : "No flags.",
    t.todaysActivities.length ? `Recorded today: ${t.todaysActivities.map((a) => `${a.name} ${a.distance_km ? `${a.distance_km} km ` : ""}${a.avg_pace ? `@ ${a.avg_pace} ` : ""}${a.avg_hr ? `HR ${a.avg_hr}` : ""}`).join("; ")}.` : "",
  ];
  return lines.filter(Boolean).join("\n");
}
