/** Phase 3 demo fixtures (preview builds and screenshots only). Pure. */
import type { ProposalView } from "../proposals";
import { travelPlans, tripsFrom, type CalEvent, type PlannedRun } from "../loops/travel";
import { backToTraining } from "../loops/recovery-week";
import { dueChecks, DEFAULT_WINDOWS, type PlannedMeal } from "../loops/meal-checks";

const ev = (p: Partial<CalEvent>): CalEvent => ({ id: Math.random().toString(36).slice(2), calendar: "travel", title: "", description: null, location: null, startDate: "2026-12-04", endDate: "2026-12-06", startAt: null, allDay: true, ...p });
const RUNS: PlannedRun[] = [
  { date: "2026-12-02", title: "800m Repeats", kind: "intervals", km: 11 },
  { date: "2026-12-04", title: "23km Long Run", kind: "long", km: 23 },
  { date: "2026-12-05", title: "12km Easy Run", kind: "easy", km: 12 },
  { date: "2026-12-18", title: "26km Long Run", kind: "long", km: 26 },
];

export function demoTravel() {
  const [paris] = travelPlans(tripsFrom([ev({ title: "Paris", description: "Eurostar 18:01" }), ev({ calendar: "primary", title: "Eurostar Paris", allDay: false, startAt: "2026-12-04T18:01:00Z" })]), RUNS);
  const [clash] = travelPlans(tripsFrom([ev({ title: "Lisbon", description: "BA 500 LHR 09:40", startDate: "2026-12-18", endDate: "2026-12-27" })]), RUNS);
  const [ask] = travelPlans(tripsFrom([ev({ title: "Geneva ski trip", startDate: "2026-12-29", endDate: "2027-01-03" })]), RUNS);
  const proposal: ProposalView = { id: 900, type: "runna-change", date: "2026-12-18", dedupeKey: "demo", title: `${clash.kind === "clash" ? clash.run.title : ""} clashes with the Lisbon departure`, body: null, payload: {}, status: "pending", runnaDone: false };
  return { paris, clash, ask, proposal };
}

export function demoSwapProposal(): ProposalView {
  return { id: 901, type: "swap-run", date: "2026-12-02", dedupeKey: "demo-swap", title: "800m Repeats → 11 km easy", body: "Recovery is off today. Accept to run it easy; then change it in Runna.", payload: { from: "800m Repeats", to: "11 km easy", target: "11 km easy" }, status: "pending", runnaDone: false };
}
export function demoCarbProposal(): ProposalView {
  return { id: 902, type: "carbs", date: "2026-12-02", dedupeKey: "demo-carbs", title: "Trim easy and rest-day carbs by 0.5 g/kg", body: "Weight is up 0.7 kg over 14 days with no muscle gain. Quality and long-run days stay as they are.", payload: { delta: -0.5 }, status: "pending", runnaDone: false };
}

export function demoMealChecks() {
  const planned: (PlannedMeal & { alternatives: { id: number; title: string; carbsG: number; proteinG: number }[] })[] = [
    { slot: "breakfast", title: "Kefir protein pot, blueberries, honey", carbsG: 85, proteinG: 35, menuItemId: 1, alternatives: [] },
    { slot: "lunch", title: "Farmer J chicken and rice bowl (+1 fist of rice)", carbsG: 120, proteinG: 42, menuItemId: 2,
      alternatives: [{ id: 3, title: "Leon chicken wrap + orange juice", carbsG: 95, proteinG: 35 }, { id: 4, title: "Salad Project chicken bowl + sourdough", carbsG: 80, proteinG: 38 }] },
    { slot: "snack", title: "Skyr and a banana", carbsG: 40, proteinG: 20, menuItemId: 5, alternatives: [] },
    { slot: "dinner", title: "Chicken, sweet potato and dhal", carbsG: 140, proteinG: 50, menuItemId: 6, alternatives: [] },
  ];
  const r = dueChecks({ nowMin: 13 * 60 + 45, mode: "each-meal", windows: DEFAULT_WINDOWS, planned, answered: ["breakfast"] });
  return { checks: r.checks.map((c) => ({ ...c, alternatives: planned.find((p) => p.slot === c.slot)!.alternatives })), recap: r.recap, adherence: "1/1 as planned · protein 1/4" };
}

export const demoBackToTraining = () => backToTraining([{ date: "2027-01-04", title: "10km Easy Run" }, { date: "2027-01-06", title: "Tempo 7km" }], []);
