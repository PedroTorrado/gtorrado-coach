/** Server: Phase 4 food and health data (N4 REDs, N5 sweat tests, N6 gut products, N8 drinks, N9 bloods). */
import { and, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays } from "../dates";
import { activities, daySummaries } from "../garmin";
import { getSetting, setSetting } from "../settings";
import type { Metrics } from "../metrics";
import { bodyEntries, runCheckIns } from "../loops/load";
import { bodyTrend, weeklyPct } from "../loops/body";
import { alcoholEffect, type DrinkLog } from "./drinks";
import { autoFlags, easyPaceChange, redsDue, redsVerdict, type RedsAnswers, type RedsData } from "./reds";
import { productScores } from "./gut-plan";
import { DEFAULT_BLOODS, type Bloods } from "./season-food";

const paceSec = (p?: string | null) => { const m = p?.match(/(\d+):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

// ---------- N8 drinks ----------

export async function drinksOn(date: string): Promise<{ coffee: number; alcohol: number }> {
  const rows = await db().select().from(schema.drinkLogs).where(eq(schema.drinkLogs.date, date));
  return { coffee: rows.filter((r) => r.kind === "coffee").length, alcohol: rows.filter((r) => r.kind === "alcohol").length };
}

export async function logDrink(date: string, kind: "coffee" | "alcohol", undo = false) {
  if (!undo) { await db().insert(schema.drinkLogs).values({ date, kind }); return; }
  const [last] = await db().select().from(schema.drinkLogs).where(and(eq(schema.drinkLogs.date, date), eq(schema.drinkLogs.kind, kind))).orderBy(desc(schema.drinkLogs.at)).limit(1);
  if (last) await db().delete(schema.drinkLogs).where(eq(schema.drinkLogs.id, last.id));
}

/** GT's own numbers after ≥ 4 weeks of logging; null before that. */
export async function drinkInsight(today: string) {
  const logs = await db().select().from(schema.drinkLogs).where(gte(schema.drinkLogs.date, addDays(today, -90)));
  if (!logs.length) return { since: null, effect: null, weekAlcohol: 0, weekCoffeePerDay: null };
  const from = logs.map((l) => l.date).sort()[0];
  const nights = (await daySummaries(from, today).catch(() => [])).map((d) => ({ date: d.date, hrv: typeof d.hrv?.last_night_avg_ms === "number" ? d.hrv.last_night_avg_ms : null, sleepH: typeof d.sleep?.total_h === "number" ? d.sleep.total_h : null }));
  const week = logs.filter((l) => l.date > addDays(today, -7));
  const days = Math.min(7, Math.max(1, Math.round((Date.parse(today) - Date.parse(from)) / 864e5) + 1));
  return {
    since: from,
    effect: alcoholEffect(logs.map((l) => ({ date: l.date, kind: l.kind as DrinkLog["kind"] })), nights, from, today, addDays),
    weekAlcohol: week.filter((l) => l.kind === "alcohol").length,
    weekCoffeePerDay: Math.round((week.filter((l) => l.kind === "coffee").length / days) * 10) / 10,
  };
}

// ---------- N4 REDs ----------

export async function redsData(today: string, m: Metrics): Promise<RedsData> {
  const [runs, body] = await Promise.all([activities(addDays(today, -84), today, "running", 200).catch(() => []), bodyEntries(today).catch(() => [])]);
  return {
    hrvDelta: m.hrv.delta, hrvSwc: m.hrv.swc, rhrDelta: m.rhr.delta,
    easyPaceChange: easyPaceChange(runs.map((a) => ({ date: (a.start_local ?? "").slice(0, 10), km: a.distance_km ?? null, paceSec: paceSec(a.avg_pace), hr: a.avg_hr ?? null })), today),
    weightWeekPct: weeklyPct(bodyTrend(body, today)),
  };
}

/** The monthly check when due, and the flags of the latest check (for 35 days). */
export async function redsState(today: string, m: Metrics) {
  const [last] = await db().select().from(schema.redsChecks).orderBy(desc(schema.redsChecks.date)).limit(1);
  const due = redsDue(last?.date ?? null, today);
  const recent = last && last.date > addDays(today, -35) ? last : null;
  return { due, last: recent ? { date: recent.date, flags: recent.flags, verdict: redsVerdict(recent.answers as RedsAnswers, await redsData(today, m)) } : null };
}

export async function saveReds(today: string, answers: RedsAnswers, m: Metrics) {
  const v = redsVerdict(answers, await redsData(today, m));
  await db().insert(schema.redsChecks).values({ date: today, answers: answers as Record<string, number>, flags: v.flags });
  return v;
}

/** Under-fuelling flags for the N2 carb rule: the latest check's (within 35 days) or today's automatic ones. */
export async function fuellingFlags(today: string, m: Metrics): Promise<number> {
  const [last] = await db().select().from(schema.redsChecks).where(gte(schema.redsChecks.date, addDays(today, -35))).orderBy(desc(schema.redsChecks.date)).limit(1).catch(() => []);
  if (last) return last.flags.length;
  return autoFlags(await redsData(today, m)).length;
}

// ---------- N5 sweat ----------

export async function sweatTests() {
  return db().select().from(schema.sweatTests).orderBy(desc(schema.sweatTests.date)).limit(10);
}

export async function saveSweatTest(v: typeof schema.sweatTests.$inferInsert) {
  await db().insert(schema.sweatTests).values(v);
}

/** Recent runs to pick for a sweat test (the last 3 days), with Garmin's temperature when the summary has it. */
export async function sweatRuns(today: string) {
  const runs = await activities(addDays(today, -3), today, "running", 10).catch(() => []);
  return runs.map((a) => {
    const t = [a.avg_temp_c, a.min_temperature, a.max_temperature].find((x): x is number => typeof x === "number") ?? null;
    return { id: a.id, date: (a.start_local ?? "").slice(0, 10), name: a.name ?? "Run", minutes: Math.round(a.duration_min ?? 0), km: a.distance_km ?? null, tempC: t };
  });
}

// ---------- N6 gut products ----------

export async function gutTable(today: string) {
  const rows = await runCheckIns(addDays(today, -180), today);
  return productScores(rows.map((r) => ({ product: r.c.product ?? null, gut: r.c.gut, date: r.date })));
}

// ---------- N9 bloods ----------

export async function getBloods(): Promise<Bloods> {
  const raw = await getSetting("bloods").catch(() => null);
  return raw ? { ...DEFAULT_BLOODS, ...(JSON.parse(raw) as Partial<Bloods>) } : DEFAULT_BLOODS;
}
export async function saveBloods(b: Partial<Bloods>) {
  await setSetting("bloods", JSON.stringify({ ...(await getBloods()), ...b }));
}

