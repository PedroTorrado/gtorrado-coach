/** C8: the London forecast by plan week, from the daily metric snapshots (the latest snapshot in each week). Pure. */
import { planWeek } from "./dates";

export type ForecastPoint = { week: number; date: string; mid: number; fitnessEquivalent: number | null };

export function forecastSeries(snaps: { date: string; mid: number | null; fe: number | null }[]): ForecastPoint[] {
  const by = new Map<number, ForecastPoint>();
  for (const s of [...snaps].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.mid == null) continue;
    const w = planWeek(s.date);
    if (w < 1 || w > 26) continue;
    by.set(w, { week: w, date: s.date, mid: s.mid, fitnessEquivalent: s.fe });
  }
  return [...by.values()].sort((a, b) => a.week - b.week);
}

/** Sundays (the end of each plan week) from week 1 to last week that have no snapshot yet: the backfill list. */
export function missingWeekEnds(have: string[], today: string, planStart: string): string[] {
  const out: string[] = [];
  const weeks = new Set(have.map((d) => planWeek(d)));
  for (let w = 1; w < planWeek(today); w++) {
    const sunday = new Date(Date.parse(`${planStart}T12:00:00Z`) + ((w - 1) * 7 + 6) * 864e5).toISOString().slice(0, 10);
    if (!weeks.has(w)) out.push(sunday);
  }
  return out;
}

export const CHECKPOINTS = [
  { name: "São Silvestre", date: "2026-12-26" },
  { name: "Cascais", date: "2027-02-07" },
];
