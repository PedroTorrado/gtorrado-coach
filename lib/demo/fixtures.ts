/**
 * A realistic snapshot of GT's data around Tue 1 Dec 2026 (from the knowledge docs), for tests, template
 * snapshots and the preview build. Deterministic: no randomness, no clock.
 */
import { addDays } from "../dates";
import type { ActivitySummary, DaySummary } from "../garmin";
import type { Prediction } from "../predict";

export const DEMO_TODAY = "2026-12-01";

/** Deterministic wobble in [-1, 1] from a day index. */
const wob = (i: number, k: number) => Math.sin(i * 1.7 + k) * 0.6 + Math.sin(i * 0.37 + k * 2) * 0.4;

/** 90 days ending on `today`: sleep 6.1 h a night over 28 days but 7.0 h over the last 7, HRV ~51, RHR ~55, VO2 57.6 -> 56.0. */
export function demoDays(today = DEMO_TODAY, n = 90): DaySummary[] {
  return Array.from({ length: n }, (_, k) => {
    const i = n - 1 - k; // days before today
    const date = addDays(today, -i);
    const sleep = i < 7 ? [7.4, 6.6, 7.6, 6.9, 7.1, 6.5, 6.9][i] : 5.9 + wob(i, 1) * 0.6;
    const vo2 = i > 41 ? 57.6 : i > 20 ? 57 : i > 7 ? 56.5 : 56;
    return {
      date,
      sleep: { total_h: Math.round(sleep * 10) / 10, score: Math.round(60 + sleep * 3) },
      hrv: { last_night_avg_ms: Math.round(52 + wob(i, 2) * 6), status: "BALANCED", baseline_low_ms: 46, baseline_high_ms: 73 },
      daily: { resting_hr: Math.round(55 + wob(i, 3) * 2), steps: Math.round(21000 + wob(i, 4) * 5000), body_battery_at_wake: 60 },
      training: { vo2max_running: vo2, acwr_ratio: 1.1 },
      training_readiness: { score: i === 0 ? 24 : 55, level: i === 0 ? "POOR" : "MODERATE", recovery_time_h: 30 },
    } as DaySummary;
  });
}

const run = (id: number, date: string, time: string, km: number, pace: string, hr: number, name: string, zones: [number, number, number, number, number]): ActivitySummary => {
  const [m, s] = pace.split(":").map(Number);
  return { id, name, type: "running", start_local: `${date} ${time}`, distance_km: km, avg_pace: pace, avg_hr: hr,
    duration_min: Math.round(km * (m + s / 60)), hr_zones: { z1_min: zones[0], z2_min: zones[1], z3_min: zones[2], z4_min: zones[3], z5_min: zones[4] } };
};

/** Last week (23-29 Nov) and this week so far (30 Nov, 1 Dec), as in the Runna doc. */
export function demoRuns(): ActivitySummary[] {
  return [
    run(101, "2026-11-23", "07:05", 11, "4:40", 152, "Tempo 5km", [5, 15, 10, 20, 2]),
    run(102, "2026-11-24", "07:40", 10.5, "5:52", 137, "Easy commute", [10, 25, 27, 0, 0]),
    run(103, "2026-11-26", "07:00", 13.4, "4:35", 155, "Broken Miles", [8, 15, 12, 22, 4]),
    run(104, "2026-11-27", "07:40", 11, "6:01", 136, "Easy commute", [12, 30, 24, 0, 0]),
    run(105, "2026-11-28", "08:30", 23, "5:43", 140, "23km Easy Run", [20, 60, 52, 0, 0]),
    run(106, "2026-11-30", "07:10", 12, "4:50", 150, "Over and Unders 2km", [8, 18, 12, 18, 2]),
    run(107, "2026-12-01", "07:20", 12, "5:59", 135, "12km Easy Run", [14, 34, 24, 0, 0]),
  ];
}

/** A forecast shaped like predict.ts's output for this data (fitness 55.7 today, about 2:56 after the plan). */
export function demoPrediction(): Prediction {
  return {
    now: [11313, 11673], end: [10320, 10800], nowMid: 11493, endMid: 10560, vdot: 55.2, basis: [], goal: 10200, needVdot: 59.6, vo2max: 56,
    evidence: [], fitnessToday: 55.7, gain: 2.1, gainWhy: "", endBasis: [], checkpoint: null, levers: [], paces: [], endEndurance: 0.03,
  };
}
