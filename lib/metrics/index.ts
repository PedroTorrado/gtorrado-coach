/**
 * The metrics service (C1): loads GT's data once per request, computes every derived number with the one
 * definition in ./defs, and saves a daily snapshot. Every screen and coach template reads from here.
 */
import { cache } from "react";
import { and, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "../dates";
import { activities, daySummaries, wakeTimes, type ActivitySummary, type DaySummary } from "../garmin";
import { getTargets, type Targets } from "../targets";
import { mondayOf } from "../weeks";
import { fitnessMetrics, hrvMetrics, kmMetrics, rhrMetrics, sleepMetrics, stepsMetrics, vo2Metrics, wakeMetrics, weightMetrics, zoneMetrics,
  type BaselineMetrics, type FitnessMetrics, type KmMetrics, type SleepMetrics, type StepsMetrics, type Vo2Metrics, type WakeMetrics, type WeightEntry, type WeightMetrics, type ZoneMetrics } from "./defs";
import { raceTime, type Prediction } from "../predict";

export const METRICS_VERSION = 1;

export type Forecast = {
  /** After-the-plan London forecast, seconds: middle and range. */
  mid: number; range: [number, number];
  /** "Fitness-equivalent" marathon today (VDOT time, full endurance assumed) and today's estimate with current endurance. */
  fitnessEquivalent: number; todayWithEndurance: number;
};

export type Metrics = {
  date: string; weekStart: string; targets: Targets;
  sleep: SleepMetrics; wake: WakeMetrics; hrv: BaselineMetrics; rhr: BaselineMetrics; steps: StepsMetrics; vo2: Vo2Metrics;
  fitness: FitnessMetrics | null; forecast: Forecast | null;
  km: KmMetrics; zones: ZoneMetrics; weight: WeightMetrics;
};

/** Pure: everything from loaded data, so tests and the demo build can call it without a database. */
export function computeMetrics(input: { date: string; targets: Targets; days: DaySummary[]; acts: ActivitySummary[]; weights: WeightEntry[]; prediction: Prediction | null; wakes?: { date: string; wakeMin: number }[] }): Metrics {
  const { date, targets, days, acts, prediction: p } = input;
  const weekStart = mondayOf(date);
  const garminWeights: WeightEntry[] = days.flatMap((d) => (typeof d.body?.weight_kg === "number" ? [{ date: d.date, kg: d.body.weight_kg, source: "garmin" }] : []));
  // Own entries win over Garmin's on the same day.
  const own = new Set(input.weights.map((w) => w.date));
  const weights = [...input.weights, ...garminWeights.filter((w) => !own.has(w.date))];
  return {
    date, weekStart, targets,
    sleep: sleepMetrics(days, date, targets.sleepH),
    wake: wakeMetrics(input.wakes ?? [], date, targets.sleepH, targets.fallAsleepMin),
    hrv: hrvMetrics(days, date), rhr: rhrMetrics(days, date), steps: stepsMetrics(days, date), vo2: vo2Metrics(days, date),
    fitness: p ? fitnessMetrics(p, targets.marathon) : null,
    forecast: p ? { mid: p.endMid, range: p.end, fitnessEquivalent: Math.round(raceTime(p.fitnessToday)), todayWithEndurance: Math.round(p.nowMid) } : null,
    km: kmMetrics(acts, date, weekStart),
    zones: zoneMetrics(acts as never, weekStart, addDays(weekStart, 6)),
    weight: weightMetrics(weights, date, targets.fallbackWeightKg),
  };
}

const loadPrediction = cache(async (date: string) => {
  const { getRunning } = await import("../dash/running");
  return (await getRunning(date === londonDate() ? undefined : date).catch(() => null))?.prediction ?? null;
});

/** Server: the day's metrics, computed once per request. */
export const getMetrics = cache(async (date: string = londonDate()): Promise<Metrics> => {
  const [targets, days, acts, weights, prediction, wakes] = await Promise.all([
    getTargets(),
    daySummaries(addDays(date, -90), date).catch(() => [] as DaySummary[]),
    activities(addDays(mondayOf(date), -7), date, "running").catch(() => [] as ActivitySummary[]),
    db().select().from(schema.bodyEntries).where(and(gte(schema.bodyEntries.date, addDays(date, -120)), lte(schema.bodyEntries.date, date)))
      .then((rows) => rows.flatMap((r) => (r.weightKg ? [{ date: r.date, kg: r.weightKg, source: r.source }] : []))).catch(() => [] as WeightEntry[]),
    loadPrediction(date),
    wakeTimes(addDays(date, -14), date).catch(() => []),
  ]);
  // C10: the run check-in's backpack tag and RPE re-score commutes in the intensity split.
  const checks = await db().select().from(schema.runCheckins).where(and(gte(schema.runCheckins.date, addDays(mondayOf(date), -7)), lte(schema.runCheckins.date, date))).catch(() => []);
  const tag = new Map(checks.map((c) => [c.activityId, c.data as { backpack?: boolean | null; rpe?: number | null }]));
  const tagged = acts.map((a) => { const c = tag.get(a.id); return c?.backpack ? { ...a, backpack: true, checkinRpe: c.rpe ?? null } : a; });
  const m = computeMetrics({ date, targets, days, acts: tagged, weights, prediction, wakes });
  await saveSnapshot(m).catch(() => {});
  return m;
});

async function saveSnapshot(m: Metrics) {
  const row = { date: m.date, version: METRICS_VERSION, data: m, updatedAt: new Date() };
  await db().insert(schema.metricSnapshots).values(row).onConflictDoUpdate({ target: schema.metricSnapshots.date, set: row });
}

/** Snapshots for a date range (trends over weeks, the forecast chart). */
export async function snapshots(from: string, to: string): Promise<{ date: string; data: Metrics }[]> {
  const rows = await db().select().from(schema.metricSnapshots).where(and(gte(schema.metricSnapshots.date, from), lte(schema.metricSnapshots.date, to)));
  return rows.map((r) => ({ date: r.date, data: r.data as Metrics }));
}

export const snapshotOn = async (date: string) =>
  (await db().select().from(schema.metricSnapshots).where(eq(schema.metricSnapshots.date, date)))[0]?.data as Metrics | undefined;
