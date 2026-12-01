/**
 * N8: coffee and alcohol, from one-tap logs. After ≥ 4 weeks of data, GT's own numbers: nights after 3+ drinks
 * against other nights (HRV, sleep). Caffeine guidance: ~3 mg/kg 45-60 min before quality sessions, nothing within
 * 8 h of the bedtime target. Pure.
 */
export type DrinkLog = { date: string; kind: "coffee" | "alcohol"; atMin?: number | null };
export type Night = { date: string; hrv: number | null; sleepH: number | null };

/** Nights after 3+ drinks vs nights after none. The night of date D shows in the Garmin summary of D+1. */
export function alcoholEffect(logs: DrinkLog[], nights: Night[], from: string, today: string, addDays: (d: string, n: number) => string) {
  const days = Math.round((Date.parse(today) - Date.parse(from)) / 864e5);
  if (days < 28) return null;
  const drinks = new Map<string, number>();
  for (const l of logs) if (l.kind === "alcohol") drinks.set(l.date, (drinks.get(l.date) ?? 0) + 1);
  const heavy: Night[] = [], dry: Night[] = [];
  for (const n of nights) {
    const before = addDays(n.date, -1);
    if (before < from) continue;
    const d = drinks.get(before) ?? 0;
    if (d >= 3) heavy.push(n); else if (d === 0) dry.push(n);
  }
  if (heavy.length < 3 || dry.length < 7) return null;
  const m = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const hrvH = m(heavy.map((n) => n.hrv)), hrvD = m(dry.map((n) => n.hrv)), slH = m(heavy.map((n) => n.sleepH)), slD = m(dry.map((n) => n.sleepH));
  const hrv = hrvH != null && hrvD != null ? Math.round(hrvH - hrvD) : null;
  const sleepMin = slH != null && slD != null ? Math.round((slH - slD) * 60) : null;
  return { nights: heavy.length, hrv, sleepMin,
    text: `Nights after 3+ drinks (${heavy.length}): HRV ${hrv == null ? "?" : `${hrv >= 0 ? "+" : "−"}${Math.abs(hrv)} ms`}, sleep ${sleepMin == null ? "?" : `${sleepMin >= 0 ? "+" : "−"}${Math.abs(sleepMin)} min`} against alcohol-free nights.` };
}

/** Caffeine: the pre-session dose and the latest time for coffee (8 h before bedtime). */
export function caffeine(weightKg: number, bedtimeMin: number | null) {
  const mg = Math.round((3 * weightKg) / 25) * 25;
  const cutoff = bedtimeMin != null ? ((bedtimeMin - 8 * 60 + 1440) % 1440) : 14 * 60;
  return { mg, cutoffMin: Math.min(cutoff, 14 * 60) };
}
