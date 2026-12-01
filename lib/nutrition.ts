import { DEFAULT_TARGETS, type Targets } from "./targets";
/** Day-type targets from the nutrition plan: carbs periodised by session, protein 130–150 g in 4 hits. */
export type DayType = "rest" | "easy" | "quality" | "pre-long" | "long";

export const DAY_TYPE_LABEL: Record<DayType, string> = {
  rest: "Rest day", easy: "Easy day", quality: "Quality day", "pre-long": "Day before long run", long: "Long-run day",
};


export function dayType(todayKinds: string[], tomorrowKinds: string[]): DayType {
  if (todayKinds.includes("long")) return "long";
  if (tomorrowKinds.includes("long")) return "pre-long";
  if (todayKinds.some((k) => ["tempo", "threshold", "intervals", "race"].includes(k))) return "quality";
  if (todayKinds.some((k) => ["easy", "other"].includes(k))) return "easy";
  return "rest";
}

/**
 * The day's food targets. Carbs per kg and protein come from the targets in settings (lib/targets.ts).
 * `recovery`: a recovery or holiday week uses the recovery day type whatever the day (protein unchanged).
 */
export function targets(type: DayType, weightKg: number, t: Targets = DEFAULT_TARGETS, recovery = false) {
  const [lo, hi] = recovery ? t.carbsGPerKg.recovery : t.carbsGPerKg[type];
  return {
    type,
    label: recovery ? "Recovery week" : DAY_TYPE_LABEL[type],
    carbsG: [Math.round(lo * weightKg), Math.round(hi * weightKg)] as [number, number],
    proteinG: t.proteinG,
    proteinHits: t.proteinServings,
  };
}

/** "525" when both ends match, else "450-525". */
export const range = ([a, b]: readonly number[]) => (a === b ? `${a}` : `${a}-${b}`);
