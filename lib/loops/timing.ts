/**
 * Phase 3: daily timing, derived from GT's data (no push notifications: GT asked for cards on Today only).
 *  - wake: the 14-day median from Garmin sleep, weekdays and weekends apart (lib/metrics wakeMetrics), or GT's override;
 *    an early departure tomorrow moves tomorrow's wake earlier;
 *  - briefing: from wake on run days (GT eats ~30 min before running), 30 min later on rest days;
 *  - bedtime: tomorrow's wake - sleep target - time to fall asleep; wind-down starts 45 min before.
 * Pure.
 */
export type TimingOverrides = { weekdayWake?: number | null; weekendWake?: number | null; bedtime?: number | null };
export type DayTiming = {
  wakeMin: number | null; tomorrowWakeMin: number | null;
  briefingMin: number | null; bedtimeMin: number | null; windDownMin: number | null;
  /** Why tomorrow's wake moved, when it did. */
  note: string | null;
};

const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
const addDay = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
export const clock = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function dayTiming(x: {
  date: string;
  wake: { weekdayMin: number | null; weekendMin: number | null };
  sleepH: number; fallAsleepMin: number;
  runToday: boolean;
  /** Tomorrow's departure (minutes after midnight) from the travel calendar, if any. */
  departTomorrowMin?: number | null;
  overrides?: TimingOverrides;
}): DayTiming {
  const o = x.overrides ?? {};
  const wakeOn = (d: string) => (isWeekend(d) ? o.weekendWake ?? x.wake.weekendMin ?? o.weekdayWake ?? x.wake.weekdayMin : o.weekdayWake ?? x.wake.weekdayMin);
  const wakeMin = wakeOn(x.date) ?? null;
  let tomorrowWakeMin = wakeOn(addDay(x.date)) ?? null;
  let note: string | null = null;
  // Out of the door 75 min after waking at the latest, on a travel morning.
  if (x.departTomorrowMin != null && tomorrowWakeMin != null && x.departTomorrowMin - 75 < tomorrowWakeMin) {
    tomorrowWakeMin = Math.max(240, x.departTomorrowMin - 75);
    note = `Tomorrow's ${clock(x.departTomorrowMin)} departure moves your wake to ${clock(tomorrowWakeMin)}.`;
  }
  const bedtimeMin = o.bedtime ?? (tomorrowWakeMin == null ? null : wrap(tomorrowWakeMin - Math.round(x.sleepH * 60) - x.fallAsleepMin));
  return {
    wakeMin, tomorrowWakeMin,
    briefingMin: wakeMin == null ? null : x.runToday ? wakeMin : wakeMin + 30,
    bedtimeMin, windDownMin: bedtimeMin == null ? null : wrap(bedtimeMin - 45), note,
  };
}

/** Minutes after midnight now is past `at`, allowing for times after midnight (a 00:15 bedtime is "tonight"). */
export function reached(nowMin: number, at: number | null): boolean {
  if (at == null) return false;
  const n = nowMin < 240 ? nowMin + 1440 : nowMin, a = at < 240 ? at + 1440 : at;
  return n >= a;
}
