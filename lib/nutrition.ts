/** Day-type targets from the nutrition plan: carbs periodised by session, protein 130–150 g in 4 hits. */
export type DayType = "rest" | "easy" | "quality" | "pre-long" | "long";

export const DAY_TYPE_LABEL: Record<DayType, string> = {
  rest: "Rest day", easy: "Easy day", quality: "Quality day", "pre-long": "Day before long run", long: "Long-run day",
};

const CARBS_G_PER_KG: Record<DayType, [number, number]> = {
  rest: [4.5, 5], easy: [5, 5], quality: [7, 7], "pre-long": [7, 9], long: [7, 9],
};

export function dayType(todayKinds: string[], tomorrowKinds: string[]): DayType {
  if (todayKinds.includes("long")) return "long";
  if (tomorrowKinds.includes("long")) return "pre-long";
  if (todayKinds.some((k) => ["tempo", "threshold", "intervals", "race"].includes(k))) return "quality";
  if (todayKinds.some((k) => ["easy", "other"].includes(k))) return "easy";
  return "rest";
}

export function targets(type: DayType, weightKg: number) {
  const [lo, hi] = CARBS_G_PER_KG[type];
  return {
    type,
    label: DAY_TYPE_LABEL[type],
    carbsG: [Math.round(lo * weightKg), Math.round(hi * weightKg)] as [number, number],
    proteinG: [130, 150] as [number, number],
    proteinHits: 4,
  };
}

/** "525" when both ends match, else "450-525". */
export const range = ([a, b]: readonly number[]) => (a === b ? `${a}` : `${a}-${b}`);
