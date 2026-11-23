import { addDays, daysBetween } from "./dates";

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function mondayOf(date: string): string {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

/** The last `n` week starts (Mondays), oldest first, ending with the week of `today`. */
export function lastWeeks(today: string, n: number): string[] {
  const m = mondayOf(today);
  return Array.from({ length: n }, (_, i) => addDays(m, -7 * (n - 1 - i)));
}

export function shortDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function weekdayShort(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
}

export const inWeek = (weekStart: string, date: string) => {
  const d = daysBetween(weekStart, date);
  return d >= 0 && d < 7;
};

/** "4:50/km" or "4:50" → seconds per km. */
export function paceSec(p: string | null | undefined): number | null {
  const m = p?.match(/(\d+):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export const round1 = (v: number) => Math.round(v * 10) / 10;
export const avg = (xs: (number | null | undefined)[]): number | null => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
