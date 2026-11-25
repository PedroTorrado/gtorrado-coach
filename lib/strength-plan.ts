/**
 * Strength planner: GT says which days this week are gym, home or off; the planner
 * places the right sessions around the runs, and suggests today's workout from the
 * last Hevy sessions (loads, reps) adjusted for recovery and the run schedule.
 * Rule-based for now, so an AI coach can take it over later.
 */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "./dates";
import { activities, daySummaries, type ActivitySummary, type DaySummary } from "./garmin";
import { isQuality } from "./runna";
import { getSetting, setSetting } from "./settings";
import { mondayOf } from "./weeks";

export type DayMode = "gym" | "home" | "off";
export type SessionKind = "lower" | "upper" | "full" | "home-legs" | "home-upper";
export const SESSION_TITLE: Record<SessionKind, string> = {
  lower: "Lower", upper: "Upper + Core", full: "Full body", "home-legs": "Home: legs + core", "home-upper": "Home: upper + core",
};

export type Exercise = { name: string; last: string | null; target: string; note?: string };
export type PlanDay = {
  date: string; mode: DayMode;
  session: SessionKind | null; title: string | null;
  done: string | null; // name of the session already logged that day
  run: { title: string; kind: string } | null;
  light: boolean; flags: string[];
};
export type TodayWorkout = {
  day: PlanDay; exercises: Exercise[]; why: string[]; minutes: number | null;
};
export type StrengthPlan = { today: string; weeks: { start: string; days: PlanDay[] }[]; preview: PlanDay[]; workout: TodayWorkout | null; next: PlanDay | null };

const LEGS: SessionKind[] = ["lower", "full", "home-legs"];
const isLegs = (k: SessionKind | null) => k !== null && LEGS.includes(k);
const day = (a: ActivitySummary) => (a.start_local ?? "").slice(0, 10);

// ---------- Parsing hevy2garmin descriptions ----------

export type LoggedExercise = { name: string; sets: string; topKg: number | null; topReps: number | null; reps: number[] };

export function parseSession(description: string): LoggedExercise[] {
  const out: LoggedExercise[] = [];
  for (const raw of description.split("\n")) {
    if (!raw.trim().startsWith("•")) continue;
    const line = raw.replace(/^[•\s]+/, "");
    const i = line.indexOf(":");
    if (i < 0) continue;
    const name = line.slice(0, i).trim(), sets = line.slice(i + 1).trim();
    if (/^warm ?up$/i.test(name)) continue;
    let weighted = [...sets.matchAll(/(\d+(?:\.\d+)?)\s*×\s*(\d+)/g)].map((m) => ({ kg: Number(m[1]), reps: Number(m[2]) }));
    const short = sets.match(/(\d+) sets · (\d+(?:\.\d+)?)kg × (\d+)/);
    if (short) weighted = Array.from({ length: Number(short[1]) }, () => ({ kg: Number(short[2]), reps: Number(short[3]) }));
    weighted = weighted.filter((w) => w.kg > 0);
    const top = weighted.length ? weighted.reduce((b, s) => (s.kg > b.kg || (s.kg === b.kg && s.reps > b.reps) ? s : b)) : null;
    const reps = weighted.length ? [] : [...sets.matchAll(/(?:^|,\s*)(\d+)(?=,|$)/g)].map((m) => Number(m[1]));
    out.push({ name, sets: short && !weighted.length ? sets.replace(/ · 0\.0kg/, "") : sets, topKg: top?.kg ?? null, topReps: top?.reps ?? null, reps });
  }
  return out;
}

const step = (name: string) => (/barbell|machine|cable|smith|leg press/i.test(name) ? 2.5 : 2);
const PLYO = /pogo|box jump|jump|bound/i;

/** Next target for one exercise, from what GT did last time. */
export function progress(e: LoggedExercise, light: boolean): Exercise {
  if (e.topKg !== null && e.topReps !== null) {
    if (light) return { name: e.name, last: e.sets, target: `2 sets at ${e.topKg} kg, stop 2-3 reps short of failure` };
    if (e.topReps >= 8) return { name: e.name, last: e.sets, target: `Top set ${e.topKg + step(e.name)} kg × 5-6`, note: "Last top set went well: add a little weight" };
    return { name: e.name, last: e.sets, target: `Top set ${e.topKg} kg × ${e.topReps + 1}`, note: "Same weight, one more rep" };
  }
  if (light && PLYO.test(e.name)) return { name: e.name, last: e.sets, target: "Skip today", note: "Saves the legs for the run" };
  if (light) return { name: e.name, last: e.sets, target: "2 easy sets" };
  return { name: e.name, last: e.sets, target: e.reps.length > 1 ? `${e.reps.length} sets of ${Math.max(...e.reps)}` : e.reps.length ? `${e.reps[0]} reps` : "Like last time" };
}

const HOME: Record<"home-legs" | "home-upper", [string, string][]> = {
  "home-legs": [
    ["Lateral band walks + clamshell", "2 rounds of 12 each side"],
    ["Pogo hops", "3 × 15"],
    ["Bulgarian split squat (backpack)", "3 × 10 each leg"],
    ["Single-leg glute bridge", "3 × 12 each leg"],
    ["Single-leg calf raise on a step", "3 × 15 each leg, slow down"],
    ["Copenhagen plank", "2 × 30 s each side"],
    ["Dead bug", "3 × 10"],
  ],
  "home-upper": [
    ["Push-ups", "3 sets, stop 2 short of failure"],
    ["Pike push-ups", "3 × 8"],
    ["Backpack rows (or door-frame rows)", "3 × 12"],
    ["Side plank", "3 × 40 s each side"],
    ["Hanging knee raise or lying leg raise", "3 × 15"],
    ["Single-leg calf raise on a step", "2 × 15 each leg"],
  ],
};

// ---------- Placing sessions in a week ----------

export type WeekInput = {
  start: string; today: string;
  modes: Record<string, DayMode>; // date -> mode, for the 7 days
  runs: Record<string, { title: string; kind: string }>;
  done: Record<string, string>; // date -> session name already logged
};

const kindOfName = (n: string): SessionKind | null =>
  /full/i.test(n) ? "full" : /lower|leg/i.test(n) ? "lower" : /upper/i.test(n) ? "upper" : /home/i.test(n) ? "home-legs" : null;

export function planWeek(w: WeekInput): PlanDay[] {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
  const doneKinds = Object.values(w.done).map(kindOfName).filter(Boolean) as SessionKind[];
  const gymDays = dates.filter((d) => w.modes[d] === "gym");
  const homeDays = dates.filter((d) => w.modes[d] === "home");
  const want: SessionKind[] = gymDays.length >= 3 ? ["lower", "upper", "full"] : gymDays.length === 2 ? ["lower", "upper"] : gymDays.length === 1 ? ["full"] : [];
  const homeWant: SessionKind[] = homeDays.map((_, i) => (i % 2 === 0 ? (gymDays.length >= 2 ? "home-upper" : "home-legs") : (gymDays.length >= 2 ? "home-legs" : "home-upper")));

  // Cost of putting legs on a day: worst the day before a long run, then before a quality run, then on the long run day.
  const legCost = (d: string) => {
    const tomorrow = w.runs[addDays(d, 1)], today = w.runs[d];
    return (tomorrow?.kind === "long" ? 10 : tomorrow && isQuality(tomorrow.kind) ? 6 : 0) + (today?.kind === "long" ? 4 : 0) - (today && isQuality(today.kind) ? 1 : 0);
  };
  const assigned: Record<string, SessionKind> = {};
  const open = gymDays.filter((d) => !w.done[d] && d >= w.today);
  // Sessions already done this week come off the list.
  const remaining = want.filter((k) => { const i = doneKinds.indexOf(k); if (i >= 0) { doneKinds.splice(i, 1); return false; } return true; });
  for (const d of gymDays.filter((x) => w.done[x])) assigned[d] = kindOfName(w.done[d]) ?? "full";
  // Legs go where they cost least; upper takes what's left.
  const legsFirst = [...remaining].sort((a, b) => Number(isLegs(b)) - Number(isLegs(a)));
  const free = [...open];
  for (const k of legsFirst) {
    if (!free.length) break;
    free.sort((a, b) => (isLegs(k) ? legCost(a) - legCost(b) : legCost(b) - legCost(a)) || a.localeCompare(b));
    const d = free.shift()!;
    // With 3 gym days, a full-body session the day before a long or hard run becomes upper so the legs stay fresh.
    assigned[d] = k === "full" && gymDays.length >= 3 && legCost(d) >= 6 ? "upper" : k;
  }
  // A spare gym day (the week's sessions are already placed or done): optional, and kind to the legs if a key run follows.
  const extra = new Set(free);
  for (const d of free) assigned[d] = legCost(d) >= 6 ? "upper" : "full";
  homeDays.forEach((d, i) => { assigned[d] = w.done[d] ? kindOfName(w.done[d]) ?? homeWant[i] : homeWant[i]; });

  return dates.map((d) => {
    const session = w.modes[d] === "off" && !w.done[d] ? null : assigned[d] ?? (w.done[d] ? kindOfName(w.done[d]) : null);
    const run = w.runs[d] ?? null, tomorrow = w.runs[addDays(d, 1)];
    const flags: string[] = [];
    let light = false;
    if (isLegs(session) && !w.done[d]) {
      if (tomorrow?.kind === "long") { light = true; flags.push(`Day before the long run: keep the legs light`); }
      else if (tomorrow && isQuality(tomorrow.kind)) { light = true; flags.push(`Day before ${tomorrow.title}: keep the legs light`); }
      if (run?.kind === "long") { light = true; flags.push("After the long run: keep it short"); }
    }
    if (extra.has(d)) flags.unshift("Extra session, optional: your week's sessions are covered");
    if (session && run && isQuality(run.kind) && !w.done[d]) flags.push("Hard day: run in the morning, gym in the evening");
    return { date: d, mode: w.modes[d] ?? "off", session, title: w.done[d] ?? (session ? SESSION_TITLE[session] : null), done: w.done[d] ?? null, run, light, flags };
  });
}

// ---------- Today's workout ----------

export function todayWorkout(d: PlanDay, history: ActivitySummary[], recovery: { sleepH: number | null; hrvStatus: string | null; readiness: number | null }): TodayWorkout | null {
  if (!d.session || d.done) return null;
  const why = [...d.flags];
  let light = d.light;
  if (recovery.sleepH !== null && recovery.sleepH < 6) { light = true; why.push(`Short night (${recovery.sleepH} h): lighter session today`); }
  if (recovery.hrvStatus && /low|poor/i.test(recovery.hrvStatus)) { light = true; why.push("HRV is low: lighter session today"); }
  if (recovery.readiness !== null && recovery.readiness < 35) { light = true; why.push(`Training readiness ${recovery.readiness}: lighter session today`); }

  if (d.session === "home-legs" || d.session === "home-upper") {
    const ex = HOME[d.session].map(([name, target]) => ({ name, last: null, target: light ? target.replace(/^3 ×/, "2 ×") : target }));
    return { day: { ...d, light }, exercises: ex, why: why.length ? why : ["No gym today: a 30-minute session with a band, a step and a backpack"], minutes: 30 };
  }
  const withSets = history.filter((a) => a.description && parseSession(a.description).length > 0);
  const lastOf = (k: SessionKind) => withSets.find((a) => kindOfName(a.name ?? "") === k);
  let src: LoggedExercise[] = [];
  if (d.session === "full") {
    const lo = lastOf("lower") ? parseSession(lastOf("lower")!.description!) : [];
    const up = lastOf("upper") ? parseSession(lastOf("upper")!.description!) : [];
    const pick = (xs: LoggedExercise[], re: RegExp) => xs.filter((e) => re.test(e.name));
    src = [...pick(lo, /pogo|squat|step up|copenhagen|calf/i), ...pick(up, /bench|pulldown|row|knee raise/i)];
    why.push("One gym day this week: the key lifts from Lower and Upper in one session");
  } else {
    const last = lastOf(d.session);
    src = last ? parseSession(last.description!) : [];
    if (last) why.push(`Based on your last ${SESSION_TITLE[d.session]} (${day(last).slice(8)}/${day(last).slice(5, 7)})`);
  }
  const minutes = d.session === "full" ? 55 : withSets.find((a) => kindOfName(a.name ?? "") === d.session)?.duration_min ?? 50;
  return { day: { ...d, light }, exercises: src.map((e) => progress(e, light)), why, minutes: Math.round(light ? minutes * 0.75 : minutes) };
}

// ---------- Loading ----------

const KEY = (monday: string) => `strength_week:${monday}`;

export async function getWeekModes(monday: string, planned: string[]): Promise<Record<string, DayMode>> {
  const saved = await getSetting(KEY(monday)).catch(() => null);
  if (saved) { try { return JSON.parse(saved); } catch { /* fall through */ } }
  // Not set yet: the gym days in the strength calendar.
  return Object.fromEntries(Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => [d, planned.includes(d) ? "gym" : "off"]));
}

export async function saveWeekModes(monday: string, modes: Record<string, DayMode>) {
  await setSetting(KEY(monday), JSON.stringify(modes));
}

export async function getStrengthPlan(today = londonDate()): Promise<StrengthPlan> {
  const mon = mondayOf(today), next = addDays(mon, 7), end = addDays(mon, 14);
  const [gym, runs, acts, days] = await Promise.all([
    db().select({ date: schema.calendarEvents.startDate }).from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.calendar, "strength"), gte(schema.calendarEvents.startDate, mon), lte(schema.calendarEvents.startDate, end))),
    db().select({ date: schema.runnaSessions.date, kind: schema.runnaSessions.kind, title: schema.runnaSessions.title }).from(schema.runnaSessions)
      .where(and(gte(schema.runnaSessions.date, mon), lte(schema.runnaSessions.date, end))).orderBy(asc(schema.runnaSessions.date)),
    activities(addDays(today, -60), today, "strength", 60).catch(() => [] as ActivitySummary[]),
    daySummaries(addDays(today, -1), today).catch(() => [] as DaySummary[]),
  ]);
  const planned = gym.map((g) => g.date);
  const runMap: Record<string, { title: string; kind: string }> = {};
  for (const r of runs) if (r.kind !== "strength" && r.kind !== "stretch" && !runMap[r.date]) runMap[r.date] = { title: r.title, kind: r.kind };
  const done: Record<string, string> = {};
  for (const a of acts) if (day(a) >= mon && !done[day(a)]) done[day(a)] = a.name ?? "Strength";

  const weeks = [];
  for (const start of [mon, next]) {
    const modes = await getWeekModes(start, planned);
    weeks.push({ start, days: planWeek({ start, today, modes, runs: runMap, done }) });
  }
  const all = weeks.flatMap((w) => w.days);
  const preview = all.filter((d) => d.date >= today).slice(0, 7);
  const t = days.find((x) => x.date === today);
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  const recovery = { sleepH: num(t?.sleep?.total_h), hrvStatus: (t?.hrv?.status as string) ?? null, readiness: num(t?.training_readiness?.score) };
  const todayDay = all.find((d) => d.date === today)!;
  return {
    today, weeks, preview,
    workout: todayWorkout(todayDay, acts, recovery),
    next: all.find((d) => d.date > today && d.session && !d.done) ?? null,
  };
}
