/**
 * "Plan my day": what to eat at each meal today, from today's and tomorrow's training (Runna + gym calendar),
 * the carb target for the day, what's already logged, the last two weeks of logging and the weight trend,
 * picking from GT's own menu. Rule-based; the AI coach can take the same inputs later.
 */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "./dates";
import { activities, daySummaries, type ActivitySummary, type DaySummary } from "./garmin";
import { mealsOn, menu as loadMenu } from "./meals";
import { slotLabel, type Meal, type MealSlot, type MenuItem } from "./meals-list";
import { dayType, targets, type DayType } from "./nutrition";
import { fitDay, type Extra } from "./food/fit";
import { DEFAULT_TARGETS } from "./targets";

export type PlanSlot = "pre-run" | "breakfast" | "lunch" | "snack" | "dinner";

export type PlanRow = {
  key: PlanSlot; label: string; when: string;
  logSlot: MealSlot; // which button the meal is logged under
  carbsG: number; proteinG: number;
  why: string[];
  logged: Pick<Meal, "title" | "carbsG" | "proteinG">[]; // already eaten for this meal today
  options: MenuItem[]; // best first (the first is the one the plan total counts)
  /** Portions added or taken away so the day adds up (N3), e.g. "+1 fist of rice, pasta or potatoes". */
  extras: Extra[];
};

export type DayPlan = {
  date: string; typeLabel: string; carbsG: [number, number]; proteinG: [number, number];
  notes: string[]; // the "why" for the whole day
  rows: PlanRow[];
  duringRun: string | null; // gels and drinks for a long run
  totals: { carbsG: number; proteinG: number }; // plan total if GT eats the first option + extras (or what's logged)
  /** How the plan total compares with the day's target (N3: within ±5%). */
  fit: { carbsTarget: number; carbsOff: number; within: boolean };
};

export type PlanInput = {
  date: string; weekday: number; // 0 = Sunday
  type: DayType; typeLabel: string; carbsG: [number, number]; weightKg: number;
  runs: { title: string; kind: string; durationMin: number | null; done: boolean }[];
  gymToday: boolean;
  meals: Pick<Meal, "slot" | "title" | "carbsG" | "proteinG">[];
  history: { date: string; target: number; carbsG: number; mealsWithCarbs: number; titles: string[] }[]; // last 14 days
  weightChangeKg: number | null; // last week vs three weeks before
  menu: MenuItem[];
  proteinG?: [number, number];
};

const r5 = (v: number) => Math.max(0, Math.round(v / 5) * 5);
const HARD = ["long", "tempo", "threshold", "intervals", "race"];

// Share of the day's carbs and the protein aim for each meal, following GT's routine:
// run first thing, breakfast after it, office lunch, a 4-5 pm snack before the gym, the biggest meal at ~9 pm.
const SHARE: Record<Exclude<PlanSlot, "pre-run">, number> = { breakfast: 0.25, lunch: 0.27, snack: 0.15, dinner: 0.33 };
const PROTEIN: Record<PlanSlot, number> = { "pre-run": 0, breakfast: 30, lunch: 40, snack: 20, dinner: 50 };

export function buildDayPlan(x: PlanInput): DayPlan {
  const notes: string[] = [];
  const run = x.runs.find((r) => !r.done) ?? null;
  const ranAlready = x.runs.some((r) => r.done);
  const firstRun = x.runs[0] ?? null;
  const longToday = x.type === "long";
  const preLong = x.type === "pre-long";

  // What the day looks like.
  if (firstRun) notes.push(`${x.typeLabel}: ${firstRun.title}${x.gymToday ? " and the gym" : ""}. Aim for ${x.carbsG[0] === x.carbsG[1] ? x.carbsG[0] : `${x.carbsG[0]}-${x.carbsG[1]}`} g carbs and 130-150 g protein.`);
  else notes.push(`${x.typeLabel}${x.gymToday ? " with the gym" : ""}. Aim for ${x.carbsG[0]}-${x.carbsG[1]} g carbs and 130-150 g protein.`);
  if (preLong) notes.push("Long run tomorrow: carbs up through the day, a big low-fibre dinner, and go easy on beans, lentils and fatty food tonight.");

  // History: if logged days came in short on carbs, or weight is drifting down, lean higher.
  let bias = 1;
  const full = x.history.filter((h) => h.mealsWithCarbs >= 3);
  if (full.length >= 2) {
    const short = full.reduce((s, h) => s + (h.target - h.carbsG) / h.target, 0) / full.length;
    if (short > 0.1) { bias += 0.1; notes.push(`On the ${full.length} days you logged fully in the last two weeks, carbs came in ${Math.round(short * 100)}% under target on average, so today's picks lean higher-carb.`); }
    else if (short < -0.1) notes.push(`Carbs on your logged days are above target on average (${Math.round(-short * 100)}%). Fine on big weeks; no need to add more.`);
    else notes.push(`Your logged days are close to target on carbs. Keep it up.`);
  }
  if (x.weightChangeKg !== null && x.weightChangeKg <= -0.7) { bias += 0.05; notes.push(`Weight is down ${Math.abs(x.weightChangeKg)} kg in about three weeks. You want to hold it, so the plan adds a little.`); }

  const recent = new Set(x.history.filter((h) => h.date >= addDays(x.date, -2)).flatMap((h) => h.titles));
  const loggedBy = (s: MealSlot) => x.meals.filter((m) => m.slot === s);

  // Before the run, only when there's a run still to do that wants fuel.
  const rows: PlanRow[] = [];
  let preCarbs = 0;
  if (run && (HARD.includes(run.kind) || (run.durationMin ?? 0) >= 75)) {
    preCarbs = run.kind === "long" ? r5(x.weightKg * 1.5) : r5(x.weightKg * 0.8);
    rows.push({
      key: "pre-run", label: "Before the run", when: run.kind === "long" ? "45-60 min before" : "~30 min before",
      logSlot: "fuel", carbsG: preCarbs, proteinG: 0, logged: loggedBy("fuel"),
      why: [run.kind === "long" ? `${run.title}: a bigger carb breakfast 45-60 min before, low in fat and fibre.` : `${run.title}: fast carbs about 30 minutes before, low in fat.`],
      options: [], extras: [],
    });
  }

  // Spread what's left over the four meals, using actual numbers for meals already logged.
  // The middle of the day's range (e.g. 375-400 g on an easy day), nudged by the history above.
  const target = Math.round(((x.carbsG[0] + x.carbsG[1]) / 2) * bias);
  const mains = ["breakfast", "lunch", "snack", "dinner"] as const;
  const loggedCarbs = mains.reduce((s, k) => s + loggedBy(k).reduce((a, m) => a + (m.carbsG ?? 0), 0), 0) + loggedBy("fuel").reduce((a, m) => a + (m.carbsG ?? 0), 0);
  const open = mains.filter((k) => loggedBy(k).length === 0);
  const openShare = open.reduce((s, k) => s + SHARE[k], 0) || 1;
  const left = Math.max(0, target - loggedCarbs - (rows.length && loggedBy("fuel").length === 0 ? preCarbs : 0));

  for (const k of mains) {
    const logged = loggedBy(k);
    const why: string[] = [];
    let carbs = logged.length ? logged.reduce((a, m) => a + (m.carbsG ?? 0), 0) : r5(left * (SHARE[k] / openShare));
    let protein = logged.length ? logged.reduce((a, m) => a + (m.proteinG ?? 0), 0) : PROTEIN[k];
    let when = "";
    if (k === "breakfast") {
      when = firstRun ? "after the run" : "morning";
      if (ranAlready || run) why.push("Breakfast after the run is your recovery meal: carbs to refill plus about 30 g protein.");
    }
    if (k === "lunch") when = "midday";
    if (k === "snack") {
      when = x.gymToday ? "4-5 pm, before the gym" : "afternoon";
      if (x.gymToday) why.push("Before the gym: protein plus some carbs so the session isn't flat.");
      if (x.type === "rest" && !x.gymToday) { carbs = Math.min(carbs, 40); protein = 20; }
    }
    if (k === "dinner") {
      when = x.gymToday ? "~9 pm, after the gym" : "evening";
      why.push(preLong ? "The night before the long run: your biggest carb meal, simple and low in fibre." : x.type === "quality" || longToday ? "Big day: 2-3 fists of starch." : "1-2 fists of starch.");
    }
    if (logged.length) why.length = 0;
    rows.push({ key: k, label: slotLabel(k), when, logSlot: k, carbsG: carbs, proteinG: protein, why, logged, options: [], extras: [] });
  }

  // Pick from the menu for each row still to eat.
  for (const row of rows) {
    if (row.logged.length) continue;
    row.options = pick(x, row, recent, preLong);
  }

  const duringRun = run?.kind === "long" && (run.durationMin ?? 0) >= 75
    ? `During ${run.title}: a gel every ~35 min (about ${Math.max(1, Math.floor((run.durationMin ?? 90) / 35))} gels, ~40 g carbs each) and an electrolyte tab in 400-600 ml of water an hour. Practise what you'll use on race day.`
    : null;

  // Make the day add up (±5% of the carb target, protein in range): best combination of options, then portions.
  const protein = x.proteinG ?? DEFAULT_TARGETS.proteinG;
  const fit = fitDay(rows.map((r) => ({ key: r.key, logged: r.logged.length > 0, carbsG: r.carbsG, proteinG: r.proteinG, options: r.options })), target, protein);
  rows.forEach((r, i) => {
    const j = fit.choice[i];
    if (j > 0) r.options = [r.options[j], ...r.options.filter((_, k) => k !== j)];
    r.extras = fit.extras.filter((e) => e.row === r.key);
  });
  return { date: x.date, typeLabel: x.typeLabel, carbsG: x.carbsG, proteinG: protein, notes, rows, duringRun, totals: fit.totals,
    fit: { carbsTarget: target, carbsOff: fit.carbsOff, within: fit.within } };
}

/** The 3 menu items that best fit a row, with GT's habits and the day's rules applied. */
function pick(x: PlanInput, row: PlanRow, recent: Set<string>, preLong: boolean): MenuItem[] {
  const slots: (MealSlot | null)[] = row.key === "pre-run" ? ["fuel", "snack", null] : [row.logSlot, null];
  const day = x.weekday;
  const text = (m: MenuItem) => `${m.title} ${m.details ?? ""}`;
  // Hard rules: things that don't belong today at all.
  const allowed = (m: MenuItem) => {
    const d = text(m);
    if (preLong && /fibre|black bean|lentil|dhal/i.test(d)) return false; // not the day before a long run
    if (row.key === "pre-run" && /\bgels?\b|electrolyte/i.test(d)) return false; // those are for during the run
    if (/friday/i.test(d) && day !== 5) return false;
    if (/sunday roast/i.test(d) && day !== 0) return false;
    if (/saturday dinner out/i.test(d) && day !== 6) return false;
    if (/client lunch/i.test(d)) return false; // not something to plan for
    return true;
  };
  const score = (m: MenuItem) => {
    if (m.carbsG == null && m.proteinG == null) return 1e6;
    const d = text(m);
    let s = Math.abs((m.carbsG ?? 0) - row.carbsG) + 2 * Math.abs((m.proteinG ?? 0) - row.proteinG);
    if (row.key === "pre-run" && ((m.fatG ?? 0) > 10 || (m.proteinG ?? 0) > 15)) s += 100; // light and fast
    if (/protein only/i.test(d) && row.key === "dinner") s += 60; // a whole plate, not just the chicken
    if (/rough estimate/i.test(d)) s += 40; // eating out varies
    if (/friday/i.test(d)) s -= 40; // GT's Friday habit, already limited to Fridays
    if (recent.has(m.title)) s += 15; // a bit of variety
    return s;
  };
  return x.menu.filter((m) => slots.includes(m.slot) && allowed(m)).sort((a, b) => score(a) - score(b) || a.title.localeCompare(b.title)).slice(0, 3);
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export async function getDayPlan(today = londonDate()): Promise<DayPlan> {
  const from = addDays(today, -21);
  const [sessions, gym, acts, days, meals, menu, past] = await Promise.all([
    db().select().from(schema.runnaSessions).where(and(gte(schema.runnaSessions.date, addDays(today, -14)), lte(schema.runnaSessions.date, addDays(today, 1)))).orderBy(asc(schema.runnaSessions.date)),
    db().select({ date: schema.calendarEvents.startDate }).from(schema.calendarEvents).where(and(eq(schema.calendarEvents.calendar, "strength"), eq(schema.calendarEvents.startDate, today))),
    activities(today, today).catch(() => [] as ActivitySummary[]),
    daySummaries(from, today).catch(() => [] as DaySummary[]),
    mealsOn(today),
    loadMenu(),
    db().select().from(schema.mealLogs).where(and(gte(schema.mealLogs.date, addDays(today, -14)), lte(schema.mealLogs.date, addDays(today, -1)))).catch(() => []),
  ]);
  const weights = days.map((d) => ({ date: d.date, w: num(d.body?.weight_kg) })).filter((d) => d.w !== null) as { date: string; w: number }[];
  const weightKg = weights.at(-1)?.w ?? 75;
  const avgW = (a: string, b: string) => { const xs = weights.filter((w) => w.date > a && w.date <= b).map((w) => w.w); return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null; };
  const now = avgW(addDays(today, -7), today), then = avgW(addDays(today, -21), addDays(today, -14));
  const kinds = (d: string) => sessions.filter((s) => s.date === d && !["stretch", "strength"].includes(s.kind)).map((s) => s.kind);
  const t = targets(dayType(kinds(today), kinds(addDays(today, 1))), weightKg);
  const ran = acts.some((a) => /running/.test(a.type ?? ""));
  const gymDone = acts.some((a) => (a.type ?? "").includes("strength"));

  // Per past day: the target that day had and what was logged.
  const byDay = new Map<string, typeof past>();
  for (const m of past) byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  const history = [...byDay.entries()].map(([date, ms]) => ({
    date, target: targets(dayType(kinds(date), kinds(addDays(date, 1))), weightKg).carbsG[0],
    carbsG: ms.reduce((s, m) => s + (m.carbsG ?? 0), 0),
    mealsWithCarbs: ms.filter((m) => m.carbsG != null && ["breakfast", "lunch", "dinner", "snack"].includes(m.slot)).length,
    titles: ms.map((m) => m.title),
  }));

  return buildDayPlan({
    date: today, weekday: new Date(`${today}T12:00:00Z`).getUTCDay(),
    type: t.type, typeLabel: t.label, carbsG: t.carbsG, weightKg,
    runs: sessions.filter((s) => s.date === today && !["stretch", "strength"].includes(s.kind)).map((s) => ({ title: s.title, kind: s.kind, durationMin: s.durationMin, done: s.completed || ran })),
    gymToday: gym.length > 0 || gymDone,
    meals, history,
    weightChangeKg: now !== null && then !== null ? Math.round((now - then) * 10) / 10 : null,
    menu, proteinG: t.proteinG,
  });
}
