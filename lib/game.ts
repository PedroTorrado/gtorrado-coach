/**
 * The game layer: XP and levels, this week's rings, streaks and badges, all computed from the same
 * Garmin + Runna + calendar data as the dashboards. Nothing is stored; it is recomputed on each view.
 */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate, PLAN_START } from "./dates";
import { activities, daySummaries, type ActivitySummary, type DaySummary } from "./garmin";
import { supplementsFor } from "./food/season-food";
import { inWeek, mondayOf, paceSec, round1, shortDate } from "./weeks";

export const XP = { km: 10, planRun: 50, gym: 40, goodNight: 20, supplement: 5 } as const;
export const GOOD_NIGHT_H = 7;

export type Ring = { key: "run" | "gym" | "sleep"; label: string; value: number; max: number; unit: string };
export type Streak = { key: string; label: string; count: number; unit: string; best: number };
export type Badge = { key: string; name: string; desc: string; earned: string | null; progress?: { value: number; max: number } };

export type Game = {
  xp: number; level: number; levelXp: number; nextLevelXp: number;
  xpThisWeek: number;
  rings: Ring[];
  streaks: Streak[];
  badges: Badge[];
};

/** Level n needs 250·n·(n+1)/2 XP in total: 250 for level 2, 750 for 3, 1500 for 4… */
export function levelFor(xp: number): { level: number; levelXp: number; nextLevelXp: number } {
  let n = 1;
  while (250 * n * (n + 1) / 2 <= xp) n++;
  const floor = 250 * (n - 1) * n / 2;
  return { level: n, levelXp: xp - floor, nextLevelXp: 250 * n };
}

type PlanRun = { date: string; kind: string; completed: boolean; distanceKm: number | null };
type Gym = { date: string };

const day = (a: ActivitySummary) => (a.start_local ?? "").slice(0, 10);
const isRun = (a: ActivitySummary) => /running/.test(a.type ?? "");
const isGym = (a: ActivitySummary) => (a.type ?? "").includes("strength");

/** supps: { date: items taken }. A "full" day is all three supplements. */
export function buildGame(today: string, acts: ActivitySummary[], plan: PlanRun[], gym: Gym[], days: DaySummary[], supps: Record<string, string[]> = {}): Game {
  const runs = acts.filter(isRun).filter((r) => day(r) >= PLAN_START);
  const gymDays = [...new Set(acts.filter(isGym).filter((a) => day(a) >= PLAN_START).map(day))].sort();
  const runDates = new Set(runs.map(day));
  const done = (p: PlanRun) => p.completed || runDates.has(p.date);
  const past = plan.filter((p) => p.date >= PLAN_START && p.date < today).sort((a, b) => a.date.localeCompare(b.date));
  const nights = days.filter((d) => d.date >= PLAN_START).map((d) => ({ date: d.date, h: typeof d.sleep?.total_h === "number" ? d.sleep.total_h : null }));
  const goodNights = nights.filter((n) => n.h !== null && n.h >= GOOD_NIGHT_H);

  const km = runs.reduce((s, r) => s + (r.distance_km ?? 0), 0);
  const planDone = plan.filter((p) => p.date >= PLAN_START && p.date <= today && done(p)).length;
  const suppCount = Object.values(supps).reduce((n, xs) => n + xs.length, 0);
  const xp = Math.round(km * XP.km + planDone * XP.planRun + gymDays.length * XP.gym + goodNights.length * XP.goodNight + suppCount * XP.supplement);

  const wk = mondayOf(today);
  const thisWeek = (date: string) => inWeek(wk, date);
  const weekKm = runs.filter((r) => thisWeek(day(r))).reduce((s, r) => s + (r.distance_km ?? 0), 0);
  const xpThisWeek = Math.round(weekKm * XP.km
    + plan.filter((p) => thisWeek(p.date) && p.date <= today && done(p)).length * XP.planRun
    + gymDays.filter(thisWeek).length * XP.gym
    + goodNights.filter((n) => thisWeek(n.date)).length * XP.goodNight
    + Object.entries(supps).filter(([d]) => thisWeek(d)).reduce((n, [, xs]) => n + xs.length, 0) * XP.supplement);

  const plannedKm = plan.filter((p) => thisWeek(p.date)).reduce((s, p) => s + (p.distanceKm ?? 0), 0);
  const rings: Ring[] = [
    { key: "run", label: "Run", value: round1(weekKm), max: round1(plannedKm) || 1, unit: "km" },
    { key: "gym", label: "Gym", value: gymDays.filter(thisWeek).length, max: Math.max(1, gym.filter((g) => thisWeek(g.date)).length), unit: "sessions" },
    { key: "sleep", label: "Sleep", value: goodNights.filter((n) => thisWeek(n.date)).length, max: 7, unit: `nights ${GOOD_NIGHT_H} h+` },
  ];

  // Streaks: count back from the most recent item.
  const runStreak = (() => { let c = 0, best = 0, cur = 0; for (const p of past) { cur = done(p) ? cur + 1 : 0; best = Math.max(best, cur); } for (let i = past.length - 1; i >= 0 && done(past[i]); i--) c++; return { c, best }; })();
  const nightStreak = (() => {
    let c = 0, best = 0, cur = 0;
    for (const n of nights) { cur = n.h !== null && n.h >= GOOD_NIGHT_H ? cur + 1 : 0; best = Math.max(best, cur); }
    for (let i = nights.length - 1; i >= 0 && nights[i].h !== null && nights[i].h! >= GOOD_NIGHT_H; i--) c++;
    return { c, best };
  })();
  const gymWeeks = (() => {
    const weeks: boolean[] = [];
    for (let w = mondayOf(PLAN_START); w < wk; w = addDays(w, 7)) {
      const planned = gym.filter((g) => inWeek(w, g.date)).length;
      if (planned === 0) continue;
      weeks.push(gymDays.filter((d) => inWeek(w, d)).length >= planned);
    }
    let c = 0, best = 0, cur = 0;
    for (const ok of weeks) { cur = ok ? cur + 1 : 0; best = Math.max(best, cur); }
    for (let i = weeks.length - 1; i >= 0 && weeks[i]; i--) c++;
    return { c, best };
  })();
  // Supplements: full days in a row, counting back from today if today is already full, else from yesterday.
  const full = (d: string) => supplementsFor(d).every((x) => supps[d]?.includes(x.key));
  const suppStreak = (() => {
    let c = 0;
    for (let d = full(today) ? today : addDays(today, -1); full(d); d = addDays(d, -1)) c++;
    let best = 0, cur = 0;
    for (let d = PLAN_START; d <= today; d = addDays(d, 1)) { cur = full(d) ? cur + 1 : 0; best = Math.max(best, cur); }
    return { c, best };
  })();
  const stacked7 = (() => { let cur = 0; for (let d = PLAN_START; d <= today; d = addDays(d, 1)) { cur = full(d) ? cur + 1 : 0; if (cur >= 7) return d; } return null; })();

  const streaks: Streak[] = [
    { key: "runs", label: "Plan runs in a row", count: runStreak.c, unit: "runs", best: runStreak.best },
    { key: "gym", label: "Full gym weeks", count: gymWeeks.c, unit: "weeks", best: gymWeeks.best },
    { key: "sleep", label: `Nights ${GOOD_NIGHT_H} h+`, count: nightStreak.c, unit: "nights", best: nightStreak.best },
    { key: "supps", label: "Supplement days", count: suppStreak.c, unit: "days", best: suppStreak.best },
  ];

  const firstRun = (pred: (r: ActivitySummary) => boolean) => [...runs].sort((a, b) => day(a).localeCompare(day(b))).find(pred);
  const longest = Math.max(0, ...runs.map((r) => r.distance_km ?? 0));
  const badge = (key: string, name: string, desc: string, hit: ActivitySummary | undefined, progress?: { value: number; max: number }): Badge =>
    ({ key, name, desc, earned: hit ? day(hit) : null, progress: hit ? undefined : progress });

  // Weeks of the plan fully completed (all planned runs done), past weeks only.
  const perfectWeek = (() => {
    for (let w = mondayOf(PLAN_START); w < wk; w = addDays(w, 7)) {
      const ps = plan.filter((p) => inWeek(w, p.date));
      if (ps.length && ps.every(done)) return addDays(w, 6);
    }
    return null;
  })();
  const sevenNights = (() => { let cur = 0; for (const n of nights) { cur = n.h !== null && n.h >= GOOD_NIGHT_H ? cur + 1 : 0; if (cur >= 7) return n.date; } return null; })();
  const bigWeek = (() => {
    for (let w = mondayOf(PLAN_START); w <= wk; w = addDays(w, 7)) {
      if (runs.filter((r) => inWeek(w, day(r))).reduce((s, r) => s + (r.distance_km ?? 0), 0) >= 70) return addDays(w, 6) <= today ? addDays(w, 6) : today;
    }
    return null;
  })();
  const twentyRuns = past.filter(done).length >= 20 ? past.filter(done)[19].date : null;

  const badges: Badge[] = [
    badge("half", "Half way", "A run of 21.1 km or more", firstRun((r) => (r.distance_km ?? 0) >= 21.1), { value: round1(longest), max: 21.1 }),
    badge("thirty", "Thirty club", "A run of 30 km or more", firstRun((r) => (r.distance_km ?? 0) >= 30), { value: round1(longest), max: 30 }),
    badge("fast10", "Quick ten", "10 km+ at 4:30/km or faster", firstRun((r) => (r.distance_km ?? 0) >= 10 && (paceSec(r.avg_pace) ?? 999) <= 270)),
    { key: "perfect", name: "Perfect week", desc: "Every Runna run in a week done", earned: perfectWeek },
    { key: "big-week", name: "70 km week", desc: "70 km or more in one week", earned: bigWeek, progress: bigWeek ? undefined : { value: Math.round(weekKm), max: 70 } },
    { key: "twenty", name: "Twenty strong", desc: "20 plan runs done", earned: twentyRuns, progress: twentyRuns ? undefined : { value: past.filter(done).length, max: 20 } },
    { key: "iron", name: "Iron habit", desc: "4 full gym weeks in a row", earned: gymWeeks.best >= 4 ? today : null, progress: gymWeeks.best >= 4 ? undefined : { value: gymWeeks.c, max: 4 } },
    { key: "stacked", name: "Stacked", desc: "All three supplements, 7 days in a row", earned: stacked7, progress: stacked7 ? undefined : { value: suppStreak.c, max: 7 } },
    { key: "sleeper", name: "Sleep streak", desc: `7 nights in a row of ${GOOD_NIGHT_H} h+`, earned: sevenNights, progress: sevenNights ? undefined : { value: nightStreak.c, max: 7 } },
  ];

  return { xp, ...levelFor(xp), xpThisWeek, rings, streaks, badges };
}

export async function getGame(today = londonDate()): Promise<Game> {
  const to = addDays(mondayOf(today), 6);
  const [acts, plan, gym, days, supps] = await Promise.all([
    activities(PLAN_START, today, undefined, 1000).catch(() => [] as ActivitySummary[]),
    db().select({ date: schema.runnaSessions.date, kind: schema.runnaSessions.kind, completed: schema.runnaSessions.completed, distanceKm: schema.runnaSessions.distanceKm })
      .from(schema.runnaSessions).where(and(gte(schema.runnaSessions.date, PLAN_START), lte(schema.runnaSessions.date, to))).orderBy(asc(schema.runnaSessions.date)),
    db().select({ date: schema.calendarEvents.startDate }).from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.calendar, "strength"), gte(schema.calendarEvents.startDate, PLAN_START), lte(schema.calendarEvents.startDate, to))),
    daySummaries(PLAN_START, today).catch(() => [] as DaySummary[]),
    db().select().from(schema.supplementLogs).where(gte(schema.supplementLogs.date, PLAN_START)).catch(() => []),
  ]);
  const byDay: Record<string, string[]> = {};
  for (const r of supps) (byDay[r.date] ??= []).push(r.item);
  return buildGame(today, acts, plan.filter((p) => !["stretch", "strength"].includes(p.kind)), gym, days, byDay);
}

export const badgeDate = (d: string | null) => (d ? shortDate(d) : null);
