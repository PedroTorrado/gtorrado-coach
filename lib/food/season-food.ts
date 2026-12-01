/** N9 and N10: bloods due dates, vitamin D in season, nitrate (beetroot) timing, and carb timing. Pure. */
import { SUPPLEMENTS } from "../supplements-list";

/** Vitamin D stays in the supplement row from October to March. */
export function supplementsFor(date: string) {
  const m = Number(date.slice(5, 7));
  const vitD = m >= 10 || m <= 3;
  return SUPPLEMENTS.filter((s) => s.key !== "vitamin-d" || vitD);
}

export type Bloods = { due: string | null; done: string | null; tests: string };
export const DEFAULT_BLOODS: Bloods = { due: "2026-12-14", done: null, tests: "ferritin and iron panel, vitamin D, B12, folate, full blood count" };

/** A card from 7 days before the due date until it's marked done. */
export function bloodsCard(b: Bloods, today: string): { title: string; lines: string[]; overdue: boolean } | null {
  if (!b.due || (b.done && b.done >= b.due)) return null;
  const days = Math.round((Date.parse(b.due) - Date.parse(today)) / 864e5);
  if (days > 7) return null;
  const when = new Date(`${b.due}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return {
    overdue: days < 0,
    title: days < 0 ? `Bloods overdue (were due ${when})` : days === 0 ? "Bloods today" : `Bloods due ${when}`,
    lines: [`Tests: ${b.tests}.`, "Fasted, first thing, after a rest day: training the day before can skew iron and ferritin."],
  };
}

/** Nitrate timing: loading in race week, a Nitrate 400 shot 2-3 h before the start; a gut test in weeks 12-13. */
export function nitrateLine(x: { raceInDays: number | null; raceName: string | null; raceKm: number | null; planWeek: number; longRunToday: boolean }): string | null {
  const big = (x.raceKm ?? 0) >= 21;
  if (x.raceInDays === 0) return `Beetroot: a Nitrate 400 shot 2-3 h before the start${x.raceName ? ` of ${x.raceName}` : ""}.`;
  if (big && x.raceInDays != null && x.raceInDays >= 1 && x.raceInDays <= 4) return "Nitrate loading: a pint of Beet It with dinner, every day until the race.";
  if (x.longRunToday && (x.planWeek === 12 || x.planWeek === 13)) return "Gut test: a Nitrate 400 shot 2-3 h before this long run, to check it sits well.";
  return null;
}

/** N10: on a rest or easy day before a quality day, most of the carbs go at dinner. */
export const dinnerCarbs = (todayType: string, tomorrowKinds: string[]) =>
  ["rest", "easy"].includes(todayType) && tomorrowKinds.some((k) => ["tempo", "intervals", "threshold", "race"].includes(k));
