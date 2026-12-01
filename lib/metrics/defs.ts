/**
 * One definition per derived number (C1). Pure functions over Garmin day summaries and activities;
 * lib/metrics/index.ts loads the data and calls each once. Screens and coach messages only ever read the results.
 *
 * Windows are always named: "last 7 nights", "last 60 days", "this week (Mon-Sun)".
 * A day summary dated D holds the night that ended on the morning of D.
 */
import { addDays, daysBetween } from "../dates";
import type { DaySummary } from "../garmin";
import type { Prediction } from "../predict";
import { raceTime } from "../predict";
import type { MarathonTier, TierKey } from "../targets";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const r1 = (x: number) => Math.round(x * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs: number[]) => {
  const m = mean(xs);
  if (m === null || xs.length < 2) return null;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
};
/** The day summaries in [from, to], by date. */
const between = (days: DaySummary[], from: string, to: string) => days.filter((d) => d.date >= from && d.date <= to);

export type Trend = "up" | "down" | "flat";
export const trendOf = (delta: number | null, flat: number): Trend => (delta === null || Math.abs(delta) < flat ? "flat" : delta > 0 ? "up" : "down");

// ---------- Sleep ----------

export type SleepMetrics = {
  targetH: number;
  /** Last night (the night ending this morning), hours asleep. */
  lastNightH: number | null;
  /** Mean of the last 7 nights with data. */
  avg7H: number | null;
  /** Of the last 7 nights with data, how many reached the target. */
  nightsAtTarget: number;
  nights: number;
  avg28H: number | null;
  /** Consecutive nights under 6 h, ending last night. */
  shortRun: number;
};

export function sleepMetrics(days: DaySummary[], today: string, targetH: number): SleepMetrics {
  const night = (d: DaySummary) => num(d.sleep?.total_h);
  const last7 = between(days, addDays(today, -6), today).map(night).filter((x): x is number => x !== null);
  const last28 = between(days, addDays(today, -27), today).map(night).filter((x): x is number => x !== null);
  const t = days.find((d) => d.date === today);
  let shortRun = 0;
  for (let d = today; ; d = addDays(d, -1)) {
    const h = night(days.find((x) => x.date === d) ?? ({} as DaySummary));
    if (h === null || h >= 6) break;
    shortRun++;
  }
  const a7 = mean(last7), a28 = mean(last28);
  return {
    targetH: targetH, lastNightH: t ? night(t) : null,
    avg7H: a7 === null ? null : r1(a7), nightsAtTarget: last7.filter((h) => h >= targetH).length, nights: last7.length,
    avg28H: a28 === null ? null : r1(a28), shortRun,
  };
}

// ---------- HRV and resting HR against a 60-day baseline ----------

export type BaselineMetrics = {
  /** Latest value (last night's HRV, today's resting HR). */
  today: number | null;
  /** Mean of the last 7 days with data. */
  avg7: number | null;
  /** Mean of the 60 days before the last 7 (so a bad week doesn't drag its own baseline). */
  baseline: number | null;
  /** Smallest worthwhile change: half a standard deviation of the baseline window. */
  swc: number | null;
  /** avg7 minus baseline. */
  delta: number | null;
  trend: Trend;
  /** Consecutive days, ending today, off baseline in the bad direction (HRV below baseline - SWC; RHR >= baseline + 5). */
  daysOff: number;
};

function baselineMetrics(days: DaySummary[], today: string, pick: (d: DaySummary) => number | null, bad: (v: number, base: number, swc: number) => boolean): BaselineMetrics {
  const vals = (from: string, to: string) => between(days, from, to).map(pick).filter((x): x is number => x !== null);
  const recent = vals(addDays(today, -6), today);
  const base = vals(addDays(today, -66), addDays(today, -7));
  const b = base.length >= 14 ? mean(base) : null;
  const s = base.length >= 14 ? sd(base) : null;
  const swc = s === null ? null : 0.5 * s;
  const a7 = mean(recent);
  const t = pick(days.find((d) => d.date === today) ?? ({} as DaySummary));
  let daysOff = 0;
  if (b !== null && swc !== null) {
    for (let d = today; ; d = addDays(d, -1)) {
      const v = pick(days.find((x) => x.date === d) ?? ({} as DaySummary));
      if (v === null || !bad(v, b, swc)) break;
      daysOff++;
    }
  }
  const delta = a7 !== null && b !== null ? a7 - b : null;
  return {
    today: t, avg7: a7 === null ? null : r1(a7), baseline: b === null ? null : r1(b), swc: swc === null ? null : r1(swc),
    delta: delta === null ? null : r1(delta), trend: trendOf(delta, swc ?? 1), daysOff,
  };
}

export const hrvMetrics = (days: DaySummary[], today: string) =>
  baselineMetrics(days, today, (d) => num(d.hrv?.last_night_avg_ms), (v, b, swc) => v < b - swc);
export const rhrMetrics = (days: DaySummary[], today: string) =>
  baselineMetrics(days, today, (d) => num(d.daily?.resting_hr), (v, b) => v >= b + 5);

export type StepsMetrics = { today: number | null; avg7: number | null; baseline: number | null; delta: number | null; trend: Trend };
export function stepsMetrics(days: DaySummary[], today: string): StepsMetrics {
  // Today's steps are still counting, so "today" is yesterday's full day when today is short.
  const m = baselineMetrics(days, addDays(today, -1), (d) => num(d.daily?.steps), () => false);
  return { today: m.today, avg7: m.avg7 === null ? null : Math.round(m.avg7), baseline: m.baseline === null ? null : Math.round(m.baseline), delta: m.delta === null ? null : Math.round(m.delta), trend: trendOf(m.delta, 1500) };
}

// ---------- Garmin VO2 max ----------

export type Vo2Metrics = {
  /** Garmin's latest running VO2 max, as Garmin shows it (raw). */
  value: number | null;
  date: string | null;
  /** Change over 28 days: latest minus the reading closest to 28 days earlier. */
  change28: number | null;
  trend: Trend;
  /** Best reading in the last 8 weeks (the forecast uses it: backpack commutes pull the latest one down). */
  best8w: number | null;
};

export function vo2Metrics(days: DaySummary[], today: string): Vo2Metrics {
  const pts = between(days, addDays(today, -90), today).map((d) => ({ date: d.date, v: num(d.training?.vo2max_running) })).filter((p): p is { date: string; v: number } => p.v !== null);
  const last = pts[pts.length - 1] ?? null;
  if (!last) return { value: null, date: null, change28: null, trend: "flat", best8w: null };
  const ref = pts.filter((p) => p.date <= addDays(last.date, -28)).pop() ?? null;
  const change = ref && daysBetween(ref.date, last.date) <= 35 ? r1(last.v - ref.v) : null;
  const best = Math.max(...pts.filter((p) => p.date >= addDays(today, -56)).map((p) => p.v));
  return { value: last.v, date: last.date, change28: change, trend: trendOf(change, 0.5), best8w: Number.isFinite(best) ? best : null };
}

// ---------- Fitness (VDOT) against the three marathon tiers ----------

export type TierFitness = { key: TierKey; label: string; secs: number;
  /** VDOT needed on race day for this time, with the race-day endurance the plan builds. */
  required: number;
  /** required minus today's fitness: points still to find. Negative = already there. */
  gapToday: number;
  /** required minus the race-day projection. Negative = on course. */
  gapRaceDay: number;
  state: "on-track" | "reach" | "stretch"; minutesToFind: number };

export type FitnessMetrics = {
  /** Fitness score (VDOT) today, from Garmin, quality sessions and races. */
  today: number;
  /** Projected fitness on race day (today plus the plan's expected gain). */
  raceDay: number;
  gain: number;
  tiers: TierFitness[];
};

/** VDOT that runs `secs` for the marathon with the given endurance cost (bisection, matching predict.ts). */
export function requiredVdot(secs: number, enduranceCost: number): number {
  let lo = 30, hi = 85;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; (raceTime(m) * (1 + enduranceCost) > secs ? (lo = m) : (hi = m)); }
  return hi;
}

export function fitnessMetrics(p: Pick<Prediction, "fitnessToday" | "gain" | "end" | "endMid" | "endEndurance">, tiers: MarathonTier[]): FitnessMetrics {
  const today = r1(p.fitnessToday), raceDay = r1(p.fitnessToday + p.gain);
  return {
    today, raceDay, gain: r1(p.gain),
    tiers: tiers.map((t) => {
      const required = r1(requiredVdot(t.secs, p.endEndurance));
      const state = p.end[1] <= t.secs ? "on-track" : p.end[0] <= t.secs ? "reach" : "stretch";
      // Gaps from the rounded figures, so "55.7 today, 58.6 needed" always reads "2.9 to find".
      return { key: t.key, label: t.label, secs: t.secs, required, gapToday: r1(required - today), gapRaceDay: r1(required - raceDay),
        state, minutesToFind: Math.max(0, Math.ceil((p.endMid - t.secs) / 60)) };
    }),
  };
}

// ---------- Weekly km (Mon-Sun) ----------

export type KmMetrics = { thisWeek: number; lastWeek: number; last7Days: number; weekStart: string };
type RunLike = { start_local?: string; distance_km?: number; type?: string };
const isRun = (a: RunLike) => /running/.test(a.type ?? "");

export function kmMetrics(acts: RunLike[], today: string, monday: string): KmMetrics {
  const sum = (from: string, to: string) => r1(acts.filter((a) => isRun(a) && (a.start_local ?? "").slice(0, 10) >= from && (a.start_local ?? "").slice(0, 10) <= to).reduce((t, a) => t + (a.distance_km ?? 0), 0));
  return { thisWeek: sum(monday, today), lastWeek: sum(addDays(monday, -7), addDays(monday, -1)), last7Days: sum(addDays(today, -6), today), weekStart: monday };
}

// ---------- Time in zone (this week, Mon-Sun) ----------

export type ZoneMetrics = { easyMin: number; moderateMin: number; hardMin: number; easyShare: number | null };
type ZoneAct = RunLike & { hr_zones?: Record<string, number | null>; duration_min?: number; backpack?: boolean; checkinRpe?: number | null };

/** Garmin zones 1-2 easy, 3 moderate, 4-5 hard. Backpack commutes count as easy whatever the HR (C10). */
export function zoneMetrics(acts: ZoneAct[], from: string, to: string): ZoneMetrics {
  let e = 0, m = 0, h = 0;
  for (const a of acts) {
    const d = (a.start_local ?? "").slice(0, 10);
    if (!isRun(a) || d < from || d > to) continue;
    // C10: backpack commutes run 5-10 bpm high, so they're judged by effort (check-in RPE), not HR zones.
    if (a.backpack) { const r = a.checkinRpe ?? 3, t = a.duration_min ?? 0; if (r >= 7) h += t; else if (r >= 5) m += t; else e += t; continue; }
    const z = a.hr_zones ?? {};
    const g = (k: string) => num(z[k]) ?? 0;
    e += g("z1_min") + g("z2_min"); m += g("z3_min"); h += g("z4_min") + g("z5_min");
  }
  const tot = e + m + h;
  return { easyMin: Math.round(e), moderateMin: Math.round(m), hardMin: Math.round(h), easyShare: tot ? Math.round((e / tot) * 100) / 100 : null };
}

// ---------- Weight ----------

export type WeightEntry = { date: string; kg: number; source: string };
export type WeightMetrics = {
  latest: WeightEntry | null;
  daysSince: number | null;
  /** Mean of entries in the last 7 days (null if none). */
  avg7: number | null;
  /** Change over 14 days: mean of the last 7 days minus mean of the 7 before (null without both). */
  trend14: number | null;
  trend: Trend;
  /** The weight the targets use: 7-day average, else the latest entry, else the fallback. */
  forTargets: number;
  stale: boolean;
};

export function weightMetrics(entries: WeightEntry[], today: string, fallback: number): WeightMetrics {
  const sorted = [...entries].filter((e) => e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1] ?? null;
  const win = (from: string, to: string) => mean(sorted.filter((e) => e.date >= from && e.date <= to).map((e) => e.kg));
  const a7 = win(addDays(today, -6), today), prev = win(addDays(today, -13), addDays(today, -7));
  const t14 = a7 !== null && prev !== null ? r1(a7 - prev) : null;
  const daysSince = latest ? daysBetween(latest.date, today) : null;
  return {
    latest, daysSince, avg7: a7 === null ? null : r1(a7), trend14: t14, trend: trendOf(t14, 0.3),
    forTargets: r1(a7 ?? latest?.kg ?? fallback), stale: daysSince === null || daysSince > 14,
  };
}

// ---------- Wake time and bedtime ----------

export type WakeMetrics = {
  /** Median wake time over the last 14 days, minutes after midnight, weekdays (Mon-Fri mornings) and weekends. */
  weekdayMin: number | null; weekendMin: number | null;
  /** Tonight's bedtime target: tomorrow's usual wake - sleep target - time to fall asleep. */
  bedtimeMin: number | null;
};

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());

export function wakeMetrics(wakes: { date: string; wakeMin: number }[], today: string, sleepH: number, fallAsleepMin: number): WakeMetrics {
  const recent = wakes.filter((w) => w.date > addDays(today, -14) && w.date <= today && w.wakeMin >= 240 && w.wakeMin <= 720);
  const weekdayMin = median(recent.filter((w) => !isWeekend(w.date)).map((w) => w.wakeMin));
  const weekendMin = median(recent.filter((w) => isWeekend(w.date)).map((w) => w.wakeMin)) ?? weekdayMin;
  const tomorrowWake = isWeekend(addDays(today, 1)) ? weekendMin : weekdayMin;
  const bedtimeMin = tomorrowWake === null ? null : (((tomorrowWake - Math.round(sleepH * 60) - fallAsleepMin) % 1440) + 1440) % 1440;
  return { weekdayMin, weekendMin, bedtimeMin };
}

/** "22:40" for 1360. */
export const clock = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
