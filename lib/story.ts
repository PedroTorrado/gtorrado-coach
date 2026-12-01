/** Sunday's weekly story card: km, sessions hit of planned, the week's best run, the fitness arrow and one coach line. Pure. */
export type StoryInput = {
  weekStart: string; planWeek: number; km: number; plannedKm: number;
  runsDone: number; runsPlanned: number; gymDone: number; gymPlanned: number;
  best: { title: string; km: number; pace: string | null } | null;
  fitnessNow: number | null; fitnessWeekAgo: number | null;
};

export type Story = {
  title: string; stats: { label: string; value: string }[]; best: string | null;
  arrow: "up" | "down" | "flat" | null; fitness: string | null; line: string;
};

export function weeklyStory(x: StoryInput): Story {
  const hit = x.runsDone + x.gymDone, planned = x.runsPlanned + x.gymPlanned;
  const d = x.fitnessNow != null && x.fitnessWeekAgo != null ? Math.round((x.fitnessNow - x.fitnessWeekAgo) * 10) / 10 : null;
  const arrow = d == null ? null : d > 0.1 ? "up" : d < -0.1 ? "down" : "flat";
  const all = planned > 0 && hit >= planned;
  const line = all ? `Every session done: ${hit} of ${planned}. That's how a block is built.`
    : planned && hit / planned >= 0.75 ? `${hit} of ${planned} sessions. Solid week; the long run is the one to protect.`
      : planned ? `${hit} of ${planned} sessions. A lighter week: next week, protect the key sessions first.`
        : `${x.km} km this week.`;
  return {
    title: `Week ${x.planWeek} of 26`,
    stats: [
      { label: "km", value: x.plannedKm ? `${x.km} / ${x.plannedKm}` : `${x.km}` },
      { label: "sessions", value: `${hit} / ${planned}` },
    ],
    best: x.best ? `${x.best.title}: ${x.best.km} km${x.best.pace ? ` at ${x.best.pace}/km` : ""}` : null,
    arrow, fitness: x.fitnessNow != null ? `Fitness ${x.fitnessNow.toFixed(1)}${d != null ? ` (${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1)})` : ""}` : null,
    line,
  };
}

/** Shown on Sunday from 17:00, and on Monday morning if it wasn't opened. */
export const storyTime = (weekday: number, hour: number) => (weekday === 0 && hour >= 17) || (weekday === 1 && hour < 10);
