/**
 * N2: weight and body composition. A 7-day rolling average and a 14-day trend (never a single weigh-in as the headline).
 * Rules (knowledge/nutrition-plan.md): trend up > 0.5 kg in 14 days with no muscle gain → propose ~0.5 g/kg fewer
 * carbs on easy and rest days only (never quality or long-run days); trend down > 0.5 %/week (or under-fuelling
 * flags) → propose adding carbs back. Never a deficit proposal before London. Pure.
 */
export type BodyEntry = { date: string; weightKg: number | null; muscleKg: number | null; fatPct: number | null; source: string };
export type BodyTrend = {
  avg7: number | null; trend14: number | null; arrow: "up" | "down" | "flat" | null;
  latest: BodyEntry | null; daysSince: number | null; stale: boolean;
  /** Skeletal muscle mass change between the last two InBody scans. */
  muscleChange: number | null;
};

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((t, x) => t + x, 0) / xs.length) * 10) / 10 : null);

export function bodyTrend(entries: BodyEntry[], today: string): BodyTrend {
  const w = entries.filter((e) => e.weightKg != null && e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const latest = w[w.length - 1] ?? null;
  const within = (from: number, to: number) => w.filter((e) => { const d = days(e.date, today); return d >= from && d < to; }).map((e) => e.weightKg!);
  const avg7 = avg(within(0, 7));
  const prev = avg(within(14, 21)) ?? avg(within(10, 24));
  const trend14 = avg7 != null && prev != null ? Math.round((avg7 - prev) * 10) / 10 : null;
  const scans = entries.filter((e) => e.muscleKg != null).sort((a, b) => a.date.localeCompare(b.date));
  const muscleChange = scans.length >= 2 ? Math.round((scans[scans.length - 1].muscleKg! - scans[scans.length - 2].muscleKg!) * 10) / 10 : null;
  const daysSince = latest ? days(latest.date, today) : null;
  return {
    avg7, trend14, arrow: trend14 == null ? null : trend14 > 0.2 ? "up" : trend14 < -0.2 ? "down" : "flat",
    latest, daysSince, stale: daysSince == null || daysSince > 14, muscleChange,
  };
}

export type CarbProposal = { key: string; title: string; body: string; delta: number; dayTypes: string[] };

/** `beforeLondon`: true until race day. Before London the coach never proposes a deficit beyond trimming easy/rest carbs. */
export function carbProposal(t: BodyTrend, weekKgPct: number | null, fuellingFlags: number): CarbProposal | null {
  if (t.trend14 != null && t.trend14 > 0.5 && !(t.muscleChange != null && t.muscleChange > 0.2)) {
    return { key: "carbs-down", delta: -0.5, dayTypes: ["easy", "rest"],
      title: "Trim easy and rest-day carbs by 0.5 g/kg",
      body: `Weight is up ${t.trend14.toFixed(1)} kg over 14 days with no muscle gain. Quality and long-run days stay as they are.` };
  }
  const falling = weekKgPct != null && weekKgPct < -0.5;
  if (falling || fuellingFlags >= 2) {
    return { key: "carbs-up", delta: 0.5, dayTypes: ["easy", "rest"],
      title: "Add 0.5 g/kg carbs on easy and rest days",
      body: falling ? `Weight is falling ${Math.abs(weekKgPct!).toFixed(1)}% a week. Mid-block, that costs recovery: add starch at lunch and dinner.`
        : "Two or more under-fuelling signs. Add starch at lunch and dinner." };
  }
  return null;
}

/** %/week from the 14-day trend and the 7-day average. */
export const weeklyPct = (t: BodyTrend) => (t.trend14 != null && t.avg7 ? Math.round((t.trend14 / 2 / t.avg7) * 1000) / 10 : null);
