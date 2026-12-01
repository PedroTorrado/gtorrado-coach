/** N11: the season's phases (from the nutrition plan and season checklist). The coach never proposes a deficit before London. */
export type SeasonPhase = { key: string; name: string; from: string; to: string; food: string };

export const SEASON: SeasonPhase[] = [
  { key: "block", name: "Marathon block", from: "2026-10-26", to: "2027-04-24", food: "Fuel the training. No deficit: hold weight, protein 4 servings a day." },
  { key: "london", name: "London Marathon", from: "2027-04-25", to: "2027-04-25", food: "Carb load 8-10 g/kg for 36-48 h before." },
  { key: "recovery", name: "Recovery", from: "2027-04-26", to: "2027-05-30", food: "Eat to appetite, protein unchanged. Runna post-race plan." },
  { key: "cut", name: "Optional cut (visible abs)", from: "2027-05-17", to: "2027-07-04", food: "Controlled 6-8 weeks, about 0.5% of body weight a week, protein up." },
  { key: "tri", name: "Triathlon season", from: "2027-07-05", to: "2027-10-17", food: "Back to fuelling for training. London triathlon 21-22 Aug, Cascais 70.3 in Oct (not decided)." },
];

export function phaseOn(date: string): SeasonPhase | null {
  return SEASON.find((p) => date >= p.from && date <= p.to) ?? null;
}

/** True before London: the only answer the carb rules accept for "may we cut?". */
export const deficitAllowed = (date: string) => date > "2027-05-16";
