/**
 * N4: a monthly under-fuelling (REDs) check. Six questions as chips plus automatic flags from the data.
 * Two or more flags: the coach raises it gently, proposes more carbs, and suggests a GP or sports doctor if it
 * persists. Not medical advice. Pure.
 */
export const REDS_QUESTIONS = [
  { key: "energy", q: "Energy most days", options: ["Good", "Up and down", "Often flat"] },
  { key: "mood", q: "Mood", options: ["Good", "Some low days", "Often low or irritable"] },
  { key: "sleep", q: "Sleep quality", options: ["Good", "Patchy", "Poor"] },
  { key: "libido", q: "Libido", options: ["Normal", "A bit lower", "Much lower"] },
  { key: "illness", q: "Colds or bugs this month", options: ["None", "One", "Two or more"] },
  { key: "niggles", q: "Niggles or slow-healing aches", options: ["None", "One", "Several"] },
] as const;
export type RedsKey = (typeof REDS_QUESTIONS)[number]["key"];
export type RedsAnswers = Partial<Record<RedsKey, 0 | 1 | 2>>;

export type RedsData = {
  /** HRV 7-day average vs baseline, ms (negative = down). */
  hrvDelta: number | null; hrvSwc: number | null;
  /** RHR 7-day average vs baseline, bpm. */
  rhrDelta: number | null;
  /** Easy pace at a similar heart rate, last 4 weeks vs 8-12 weeks ago, s/km (positive = slower). */
  easyPaceChange: number | null;
  /** Weight change, %/week. */
  weightWeekPct: number | null;
};

/** Automatic flags from the data (any day, not only check days). */
export function autoFlags(d: RedsData): string[] {
  const out: string[] = [];
  if (d.rhrDelta != null && d.rhrDelta >= 3) out.push(`Resting HR up ${Math.round(d.rhrDelta)} bpm on your baseline`);
  if (d.hrvDelta != null && d.hrvDelta < -Math.max(d.hrvSwc ?? 0, 3)) out.push(`HRV down ${Math.round(-d.hrvDelta)} ms on your baseline`);
  if (d.easyPaceChange != null && d.easyPaceChange >= 5) out.push(`Easy pace ${Math.round(d.easyPaceChange)} s/km slower at the same heart rate`);
  if (d.weightWeekPct != null && d.weightWeekPct < -0.5) out.push(`Weight falling ${Math.abs(d.weightWeekPct).toFixed(1)}% a week`);
  return out;
}

/** Flags from the answers: the worst option on any question. */
export function answerFlags(a: RedsAnswers): string[] {
  return REDS_QUESTIONS.filter((q) => a[q.key] === 2).map((q) => `${q.q}: ${q.options[2].toLowerCase()}`);
}

export function redsVerdict(a: RedsAnswers, d: RedsData) {
  const flags = [...answerFlags(a), ...autoFlags(d)];
  const raise = flags.length >= 2;
  return {
    flags, raise,
    text: raise
      ? "A few signs point to not eating enough for the training. It's common mid-block and easy to fix: more carbs on easy days first."
      : flags.length === 1 ? "One sign to keep an eye on. Nothing to change yet." : "No under-fuelling signs. Keep fuelling the training.",
    doctor: raise ? "If this is still the case in 2-4 weeks, see your GP or a sports doctor. This isn't medical advice." : null,
  };
}

/** The check is due once a month (28 days since the last one). */
export const redsDue = (last: string | null, today: string) => !last || (Date.parse(today) - Date.parse(last)) / 864e5 >= 28;

/** Easy runs only (by HR band, ≥ 5 km): pace at a similar HR, recent vs earlier. Positive = slower now. */
export function easyPaceChange(runs: { date: string; km: number | null; paceSec: number | null; hr: number | null }[], today: string): number | null {
  const ok = runs.filter((r) => (r.km ?? 0) >= 5 && r.paceSec && r.hr && r.hr >= 128 && r.hr <= 150);
  const age = (d: string) => (Date.parse(today) - Date.parse(d)) / 864e5;
  const recent = ok.filter((r) => age(r.date) <= 28), early = ok.filter((r) => age(r.date) >= 56 && age(r.date) <= 84);
  if (recent.length < 3 || early.length < 3) return null;
  const m = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
  // Only meaningful at a similar heart rate.
  if (Math.abs(m(recent.map((r) => r.hr!)) - m(early.map((r) => r.hr!))) > 4) return null;
  return Math.round(m(recent.map((r) => r.paceSec!)) - m(early.map((r) => r.paceSec!)));
}
