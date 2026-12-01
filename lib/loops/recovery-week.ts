/**
 * Phase 3: recovery and holiday weeks. A week is a recovery week when Runna's plan says so (week 10, the ski trip,
 * 28 Dec - 3 Jan) or GT tagged it in Settings. In one: no prescribed strength (optional 15-20 min mobility),
 * activities logged with no targets, the recovery day type for food (protein unchanged), Today about sleep, HRV and
 * resting HR. The last day shows "back to training". The 2 days after a race get race recovery. Pure.
 */
import { addDays, planWeek } from "../dates";

/** Runna's own holiday/recovery weeks (knowledge/london-2027-runna-plan.md). Down weeks 14 and 20 stay training weeks. */
export const RUNNA_RECOVERY_WEEKS = [10];

const monday = (d: string) => { const w = new Date(`${d}T12:00:00Z`).getUTCDay(); return addDays(d, -((w + 6) % 7)); };

/** `tagged`: Mondays GT marked as recovery weeks. */
export function isRecoveryWeek(date: string, tagged: string[] = []): boolean {
  return RUNNA_RECOVERY_WEEKS.includes(planWeek(date)) || tagged.includes(monday(date));
}

export type RecoveryState =
  | { kind: "none" }
  | { kind: "recovery-week"; lastDay: boolean; until: string }
  | { kind: "post-race"; race: string; day: 1 | 2 };

export function recoveryState(date: string, tagged: string[], races: { name: string; date: string }[]): RecoveryState {
  if (isRecoveryWeek(date, tagged)) {
    const until = addDays(monday(date), 6);
    return { kind: "recovery-week", lastDay: date === until, until };
  }
  const r = races.find((x) => x.date < date && x.date >= addDays(date, -2));
  if (r) return { kind: "post-race", race: r.name, day: (date === addDays(r.date, 1) ? 1 : 2) };
  return { kind: "none" };
}

export type BackCard = { title: string; lines: string[] };

/** The "back to training" card for the last day of a recovery week: next week's first sessions and any flags. */
export function backToTraining(next: { date: string; title: string }[], flags: string[]): BackCard {
  const first = next.slice(0, 3).map((s) => `${new Date(`${s.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}: ${s.title}`);
  return {
    title: "Back to training tomorrow",
    lines: [...(first.length ? first : ["Your plan for next week isn't in yet."]), ...(flags.length ? flags : ["Sleep, HRV and resting HR are back to normal: start as planned."])],
  };
}

export function postRaceLines(race: string, day: 1 | 2): string[] {
  return day === 1
    ? [`The day after ${race}: walk or 20-30 min very easy at most. No strength.`, "Carbs and 4 protein servings to refill; sleep is the priority tonight."]
    : [`Two days after ${race}: easy running only if the legs feel normal. Strength waits another day.`];
}
