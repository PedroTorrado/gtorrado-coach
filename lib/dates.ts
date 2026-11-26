import { TZ } from "./env";

/** YYYY-MM-DD in London for an instant (default now). */
export function londonDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

export function weekday(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
}

export const RACES = [
  { name: "Cascais Half", date: "2027-02-07", distanceKm: 21.1 },
  { name: "TCS London Marathon", date: "2027-04-25", distanceKm: 42.2, goal: "sub-2:50" },
];

/** Runna week 1 starts Mon 26 Oct 2026 (week 4 = 16–22 Nov, per the event links). */
export const PLAN_START = "2026-10-26";

export function planWeek(date: string): number {
  return Math.floor(daysBetween(PLAN_START, date) / 7) + 1;
}
