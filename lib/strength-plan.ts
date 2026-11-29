/**
 * Strength planner: GT says which days this week are gym, home or off; the planner
 * places the right sessions around the runs, and suggests today's workout from the
 * last Hevy sessions (loads, reps) adjusted for recovery and the run schedule.
 * Rule-based for now, so an AI coach can take it over later.
 */
import { total } from "./workout-time";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "./dates";
import { activities, daySummaries, type ActivitySummary, type DaySummary } from "./garmin";
import { isQuality } from "./runna";
import { getSetting, setSetting } from "./settings";
import { mondayOf } from "./weeks";
import { defaultSession, parsePlanSession, sessionItems, SPLIT_WHY, toExercise, type PlanSession, type PlanType, type Templates } from "./strength-templates";

export type DayMode = "gym" | "home" | "off";
export type SessionKind = "lower" | "upper" | "full" | "a" | "b" | "one" | "home-legs" | "home-upper";
export const SESSION_TITLE: Record<SessionKind, string> = {
  lower: "Lower", upper: "Upper + Core", full: "Full Body", a: "Strength A: legs + push", b: "Strength B: hips + pull", one: "Strength: all-in-one", "home-legs": "Home: legs + core", "home-upper": "Home: upper + core",
};

/** priority 1 = main lift, 2 = runner-specific (plyos, calves, Copenhagen), 3 = accessory. The pop-up trims by priority. */
export type Exercise = { name: string; last: string | null; target: string; lightTarget: string; note?: string; coach?: string; priority: 1 | 2 | 3; plyo: boolean };
export type PlanDay = {
  date: string; mode: DayMode;
  session: SessionKind | null; title: string | null;
  done: string | null; // name of the session already logged that day
  run: { title: string; kind: string } | null;
  light: boolean; flags: string[];
  why: string | null; // why this session sits on this day
};
export type TodayWorkout = {
  day: PlanDay; exercises: Exercise[]; why: string[]; minutes: number | null;
  feel: { feel: Feel; reason: string } | null; // suggested from Garmin (today only)
  planLight: boolean; // light because of the run schedule, whatever GT feels like
};
export type StrengthPlan = {
  today: string; weeks: { start: string; days: PlanDay[] }[]; preview: PlanDay[];
  workout: TodayWorkout | null; next: PlanDay | null;
  workouts: Record<string, TodayWorkout>; // every upcoming session in the preview, for the pop-up
  home: { legs: Exercise[]; upper: Exercise[] };
};

const LEGS: SessionKind[] = ["lower", "full", "a", "b", "one", "home-legs"];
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

const MAIN = /squat|deadlift|bench|press|pulldown|row|step up|lunge|split squat|hip thrust|pull ?up/i;
const RUNNER = /pogo|jump|bound|calf|copenhagen|tibialis/i;
const priorityOf = (name: string): 1 | 2 | 3 => (MAIN.test(name) && !/shoulder press/i.test(name) ? 1 : RUNNER.test(name) || /shoulder press/i.test(name) ? 2 : 3);

/** Next target for one exercise, from what GT did last time. */
export function progress(e: LoggedExercise, light: boolean): Exercise {
  const base = { name: e.name, last: e.sets, priority: priorityOf(e.name), plyo: PLYO.test(e.name) };
  let target: string, note: string | undefined, lightTarget: string;
  if (e.topKg !== null && e.topReps !== null) {
    lightTarget = `2 sets at ${e.topKg} kg, stop 2-3 reps short of failure`;
    if (e.topReps >= 8) { target = `Top set ${e.topKg + step(e.name)} kg × 5-6`; note = "Last top set went well: add a little weight"; }
    else { target = `Top set ${e.topKg} kg × ${e.topReps + 1}`; note = "Same weight, one more rep"; }
  } else {
    lightTarget = base.plyo ? "Skip today" : "2 easy sets";
    target = e.reps.length > 1 ? `${e.reps.length} sets of ${Math.max(...e.reps)}` : e.reps.length ? `${e.reps[0]} reps` : "Like last time";
  }
  if (light) return { ...base, target: lightTarget, lightTarget, note: base.plyo ? "Saves the legs for the run" : undefined };
  return { ...base, target, lightTarget, note };
}

const homeExercise = ([name, target]: [string, string]): Exercise => ({
  name, last: null, target, lightTarget: target.replace(/^3 ×/, "2 ×").replace(/^3 sets/, "2 sets"), priority: priorityOf(name) === 3 && /push-up|bridge|row/i.test(name) ? 1 : priorityOf(name), plyo: PLYO.test(name),
});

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
  /all-in-one/i.test(n) ? "one" : /strength a\b/i.test(n) ? "a" : /strength b\b/i.test(n) ? "b"
    : /full/i.test(n) ? "full" : /lower|leg/i.test(n) ? "lower" : /upper/i.test(n) ? "upper" : /home/i.test(n) ? "home-legs" : null;

const runText = (r: { title: string; kind: string } | undefined) => (r ? r.title : "a rest day");

export function planWeek(w: WeekInput): PlanDay[] {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
  const done: Record<string, string> = Object.fromEntries(Object.entries(w.done).filter(([d]) => dates.includes(d)));
  const n0 = dates.filter((d) => w.modes[d] === "gym").length;
  // A session from the 3-day plan counts towards the matching 2-day or 1-day session.
  const equiv = (k: SessionKind): SessionKind => (n0 === 2 ? (k === "lower" ? "a" : k === "full" || k === "upper" ? "b" : k) : n0 === 1 && ["lower", "upper", "full", "a", "b"].includes(k) ? "one" : k);
  const doneKinds = (Object.values(done).map(kindOfName).filter(Boolean) as SessionKind[]).map(equiv);
  const gymDays = dates.filter((d) => w.modes[d] === "gym");
  const homeDays = dates.filter((d) => w.modes[d] === "home");
  const n = gymDays.length;
  // 3 days = the plan as written; 2 and 1 days get their own splits built from it.
  const want: SessionKind[] = n >= 4 ? ["lower", "upper", "full", "upper"] : n === 3 ? ["lower", "upper", "full"] : n === 2 ? ["a", "b"] : n === 1 ? ["one"] : [];
  const homeWant: SessionKind[] = homeDays.map((_, i) => (i % 2 === 0 ? (n >= 2 ? "home-upper" : "home-legs") : (n >= 2 ? "home-legs" : "home-upper")));

  // Cost of putting legs on a day: worst the day before a long run, then before a quality run, then on the long run day.
  const legCost = (d: string) => {
    const tomorrow = w.runs[addDays(d, 1)], today = w.runs[d];
    return (tomorrow?.kind === "long" ? 10 : tomorrow && isQuality(tomorrow.kind) ? 6 : 0) + (today?.kind === "long" ? 4 : 0) - (today && isQuality(today.kind) ? 1 : 0);
  };
  const assigned: Record<string, SessionKind> = {};
  const why: Record<string, string> = {};
  const open = gymDays.filter((d) => !done[d] && d >= w.today);
  // Sessions already done this week come off the list.
  const doneLeft = [...doneKinds];
  const remaining = want.filter((k) => { const i = doneLeft.indexOf(k); if (i >= 0) { doneLeft.splice(i, 1); return false; } return true; });
  for (const d of gymDays.filter((x) => done[x])) assigned[d] = kindOfName(done[d]) ?? "full";
  // Legs go where they cost least; upper takes what's left.
  const legsFirst = [...remaining].sort((a, b) => Number(isLegs(b)) - Number(isLegs(a)));
  const free = [...open];
  const doneList = [...new Set(Object.keys(done).sort().map((d) => done[d]))].join(" and ");
  for (const k of legsFirst) {
    if (!free.length) break;
    free.sort((a, b) => (isLegs(k) ? legCost(a) - legCost(b) : legCost(b) - legCost(a)) || a.localeCompare(b));
    const d = free.shift()!;
    const tomorrow = w.runs[addDays(d, 1)];
    // With 3+ gym days, a full-body session the day before a long or hard run becomes upper so the legs stay fresh.
    const swap = k === "full" && n >= 3 && legCost(d) >= 6;
    if (k === "a" || k === "b" || k === "one") {
      assigned[d] = k;
      why[d] = (k === "a" ? "Strength A goes on your gym day furthest from a hard run: it's the heaviest on the legs."
        : k === "b" ? "Strength B on your other gym day: hips and hamstrings, lighter on the quads than A."
          : "Your only gym day this week, so one session covers the essentials.") + (legCost(d) >= 6 ? ` Tomorrow is ${runText(tomorrow)}: kept light.` : "");
      continue;
    }
    assigned[d] = swap ? "upper" : k;
    why[d] = k === "lower"
      ? (legCost(d) >= 6
        ? `Your only option for legs this week, though tomorrow is ${runText(tomorrow)}: kept light.`
        : `Legs go on your gym day furthest from a hard run. Tomorrow is ${runText(tomorrow)}, so they recover in time.`)
      : k === "upper" && !swap
        ? (legCost(d) >= 6 ? `Upper here because tomorrow is ${runText(tomorrow)}: your legs stay fresh for it.`
          : doneKinds.includes("lower") ? `Lower is done this week, so this one is Upper.` : `Lower has the better day for the legs, so this one is Upper.`)
        : swap ? `Would be Full body, but tomorrow is ${runText(tomorrow)}, so upper only to keep the legs fresh.`
          : n === 1 ? `Your only gym day this week, so one session covers legs and upper body.`
            : doneList ? `${doneList} already done this week, so this is a full-body top-up.` : `Third gym day: a full-body top-up with the key lifts.`;
  }
  // Spare gym days (the week's sessions are already placed or done): optional, and kind to the legs if a key run follows.
  for (const d of free) {
    const tomorrow = w.runs[addDays(d, 1)];
    assigned[d] = legCost(d) >= 6 ? "upper" : "full";
    why[d] = `Bonus session: ${doneList || "your planned sessions"} ${doneList ? "already done" : "are covered"} this week. ` +
      (legCost(d) >= 6 ? `Upper only, as tomorrow is ${runText(tomorrow)}.` : "A short full-body top-up.");
  }
  homeDays.forEach((d, i) => {
    assigned[d] = done[d] ? kindOfName(done[d]) ?? homeWant[i] : homeWant[i];
    why[d] = `Home day: about 30 minutes with a band, a step and a backpack. ${assigned[d] === "home-legs" ? "Legs and core" : "Upper body and core"} this time${n >= 2 ? ", as the gym days cover the rest" : ""}.`;
  });

  return dates.map((d) => {
    const session = w.modes[d] === "off" && !done[d] ? null : assigned[d] ?? (done[d] ? kindOfName(done[d]) : null);
    const run = w.runs[d] ?? null, tomorrow = w.runs[addDays(d, 1)];
    const flags: string[] = [];
    let light = false;
    if (isLegs(session) && !done[d]) {
      if (tomorrow?.kind === "long") { light = true; flags.push("Day before the long run: keep the legs light"); }
      else if (tomorrow && isQuality(tomorrow.kind)) { light = true; flags.push(`Day before ${tomorrow.title}: keep the legs light`); }
      if (run?.kind === "long") { light = true; flags.push("After the long run: keep it short"); }
    }
    if (session && run && isQuality(run.kind) && !done[d] && !flags.length) flags.push("Hard day: run in the morning, gym in the evening");
    return {
      date: d, mode: w.modes[d] ?? "off", session, title: done[d] ?? (session ? SESSION_TITLE[session] : null), done: done[d] ?? null, run, light, flags,
      why: done[d] ? "Done: logged in Hevy." : why[d] ?? null,
    };
  });
}

// ---------- Today's workout ----------

export type Recovery = { sleepH: number | null; hrvStatus: string | null; readiness: number | null; bodyBattery: number | null };
const NO_RECOVERY: Recovery = { sleepH: null, hrvStatus: null, readiness: null, bodyBattery: null };
export type Feel = "fresh" | "ok" | "tired";

/** Suggested answer to "How do you feel?" from last night's Garmin data. GT can always change it. */
export function suggestFeel(r: Recovery): { feel: Feel; reason: string } | null {
  if (r.sleepH === null && r.hrvStatus === null && r.readiness === null && r.bodyBattery === null) return null;
  const bad: string[] = [], good: string[] = [];
  if (r.sleepH !== null) (r.sleepH < 6 ? bad : r.sleepH >= 7 ? good : []).push(`${r.sleepH} h sleep`);
  if (r.hrvStatus) (/low|poor|unbalanced/i.test(r.hrvStatus) ? bad : /balanced/i.test(r.hrvStatus) ? good : []).push(`HRV ${r.hrvStatus.toLowerCase()}`);
  if (r.readiness !== null) (r.readiness < 40 ? bad : r.readiness >= 70 ? good : []).push(`readiness ${r.readiness}`);
  if (r.bodyBattery !== null) (r.bodyBattery < 30 ? bad : r.bodyBattery >= 70 ? good : []).push(`Body Battery ${r.bodyBattery}`);
  const all = [r.sleepH !== null ? `${r.sleepH} h sleep` : null, r.hrvStatus ? `HRV ${r.hrvStatus.toLowerCase()}` : null, r.readiness !== null ? `readiness ${r.readiness}` : null, r.bodyBattery !== null ? `Body Battery ${r.bodyBattery}` : null].filter(Boolean).join(", ");
  if (bad.length) return { feel: "tired", reason: `Suggested from your watch: ${bad.join(", ")}.` };
  if (good.length >= 2) return { feel: "fresh", reason: `Suggested from your watch: ${good.join(", ")}.` };
  return { feel: "ok", reason: `Suggested from your watch: ${all}.` };
}

/** The full workout for a planned day. Recovery data only exists for today. */
export function todayWorkout(d: PlanDay, history: ActivitySummary[], recovery: Recovery = NO_RECOVERY, templates?: Templates): TodayWorkout | null {
  if (!d.session || d.done) return null;
  const why = [...(d.why ? [d.why] : []), ...d.flags];
  let light = d.light;
  const feel = suggestFeel(recovery);
  if (feel?.feel === "tired") { light = true; why.push(`Lighter session suggested: ${feel.reason.replace("Suggested from your watch: ", "").replace(/\.$/, "")}`); }

  if (d.session === "home-legs" || d.session === "home-upper") {
    const ex = HOME[d.session].map(homeExercise);
    return { day: { ...d, light }, exercises: ex, why, minutes: 30, feel, planLight: d.light };
  }
  const t = templates ?? { lower: defaultSession("lower"), upper: defaultSession("upper"), full: defaultSession("full") };
  const kind = d.session as "lower" | "upper" | "full" | "a" | "b" | "one";
  const logged = history.filter((a) => a.description).map((a) => parseSession(a.description!)).filter((x) => x.length);
  const items = sessionItems(kind, t);
  if (kind === "a" || kind === "b" || kind === "one") why.push(SPLIT_WHY[kind]);
  else if (t[kind].week) why.push(`From your strength plan, week ${t[kind].week}.`);
  const exercises = items.map((i) => toExercise(i, logged));
  const minutes = Math.max(15, Math.round(total(exercises, light) / 5) * 5);
  return { day: { ...d, light }, exercises, why, minutes, feel, planLight: d.light };
}

/** The plan's sessions for the week of `date`: that week's calendar event per type, else the latest before it, else the built-in copy. */
export function templatesFor(date: string, sessions: (PlanSession & { date: string })[]): Templates {
  const mon = mondayOf(date);
  const pickT = (type: PlanType) => {
    const ofType = sessions.filter((s) => s.type === type).sort((a, b) => a.date.localeCompare(b.date));
    return ofType.find((s) => mondayOf(s.date) === mon) ?? [...ofType].reverse().find((s) => s.date <= date) ?? ofType[0] ?? defaultSession(type);
  };
  return { lower: pickT("lower"), upper: pickT("upper"), full: pickT("full") };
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
    db().select({ date: schema.calendarEvents.startDate, title: schema.calendarEvents.title, description: schema.calendarEvents.description }).from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.calendar, "strength"), gte(schema.calendarEvents.startDate, addDays(mon, -42)), lte(schema.calendarEvents.startDate, end))),
    db().select({ date: schema.runnaSessions.date, kind: schema.runnaSessions.kind, title: schema.runnaSessions.title }).from(schema.runnaSessions)
      .where(and(gte(schema.runnaSessions.date, mon), lte(schema.runnaSessions.date, end))).orderBy(asc(schema.runnaSessions.date)),
    activities(addDays(today, -60), today, "strength", 60).catch(() => [] as ActivitySummary[]),
    daySummaries(addDays(today, -1), today).catch(() => [] as DaySummary[]),
  ]);
  const planned = gym.filter((g) => g.date >= mon).map((g) => g.date);
  const planSessions = gym.flatMap((g) => { const p = g.description ? parsePlanSession(g.description, g.title) : null; return p ? [{ ...p, date: g.date }] : []; });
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
  const recovery = { sleepH: num(t?.sleep?.total_h), hrvStatus: (t?.hrv?.status as string) ?? null, readiness: num(t?.training_readiness?.score), bodyBattery: num(t?.daily?.body_battery_at_wake) };
  const todayDay = all.find((d) => d.date === today)!;
  const workouts: Record<string, TodayWorkout> = {};
  for (const d of preview) { const w = todayWorkout(d, acts, d.date === today ? recovery : NO_RECOVERY, templatesFor(d.date, planSessions)); if (w) workouts[d.date] = w; }
  return {
    today, weeks, preview, workouts,
    home: { legs: HOME["home-legs"].map(homeExercise), upper: HOME["home-upper"].map(homeExercise) },
    workout: workouts[today] ?? null,
    next: all.find((d) => d.date > today && d.session && !d.done) ?? null,
  };
}
