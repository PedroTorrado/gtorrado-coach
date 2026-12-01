/**
 * N1: plan-and-confirm meals. GT doesn't track food: the day is pre-built from the menu (N3), and ~30 min after each
 * usual meal window Today asks "Kefir pot, blueberries, honey as usual?" → Yes / Swap / Skip. Yes logs the planned
 * macros. Unanswered checks roll into the evening recap instead of nagging. In "recap" mode only the evening recap
 * shows. Adherence (meals as planned, protein servings out of 4) is the headline; grams are secondary. Pure.
 */
export type CheckSlot = "breakfast" | "lunch" | "snack" | "dinner";
export const CHECK_SLOTS: CheckSlot[] = ["breakfast", "lunch", "snack", "dinner"];
export type Answer = "as-planned" | "swapped" | "skipped";

/** GT's routine (nutrition plan): breakfast after the morning run, office lunch, 4-5 pm snack, dinner ~21:00. */
export const DEFAULT_WINDOWS: Record<CheckSlot, number> = { breakfast: 8 * 60, lunch: 13 * 60, snack: 16 * 60 + 30, dinner: 21 * 60 };

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** Learned from when GT answers: the median answer time minus the 30-min delay, once there are 5+ answers for a slot. */
export function mealWindows(answers: { slot: CheckSlot; atMin: number }[]): Record<CheckSlot, number> {
  const out = { ...DEFAULT_WINDOWS };
  for (const s of CHECK_SLOTS) {
    const xs = answers.filter((a) => a.slot === s).map((a) => a.atMin);
    if (xs.length >= 5) out[s] = Math.max(5 * 60, median(xs) - 30);
  }
  return out;
}

export type PlannedMeal = { slot: CheckSlot; title: string; carbsG: number; proteinG: number; menuItemId: number | null };
export type Check = { slot: CheckSlot; meal: PlannedMeal; question: string };

const LABEL: Record<CheckSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", snack: "Snack", dinner: "Dinner" };

/** Which checks Today shows now. `answered`: slots already logged or answered today. */
export function dueChecks(x: { nowMin: number; mode: "each-meal" | "recap"; windows: Record<CheckSlot, number>; planned: PlannedMeal[]; answered: CheckSlot[] }): { checks: Check[]; recap: boolean } {
  const open = x.planned.filter((m) => !x.answered.includes(m.slot));
  const recapAt = 21 * 60 + 45;
  const recap = x.nowMin >= recapAt || x.nowMin < 4 * 60;
  // In the recap everything still open is asked (dinner included); during the day only meals whose window has passed.
  const due = recap ? open : x.mode === "each-meal" ? open.filter((m) => x.windows[m.slot] + 30 <= x.nowMin) : [];
  // Outside the recap, one check at a time (the latest due one); earlier unanswered ones wait for the recap.
  const shown = recap ? due : due.slice(-1);
  return { checks: shown.map((meal) => ({ slot: meal.slot, meal, question: `${LABEL[meal.slot]}: ${meal.title} as planned?` })), recap: recap && shown.length > 0 };
}

export type Adherence = { asPlanned: number; answered: number; proteinHits: number; proteinServings: number; pct: number | null };

/** Meals as planned (%) and protein servings hit (a serving = a meal with ≥ 25 g protein, out of 4). */
export function adherence(log: { slot: string; status: Answer | null; proteinG: number | null }[], servings = 4): Adherence {
  const main = log.filter((l) => (CHECK_SLOTS as string[]).includes(l.slot));
  const answered = main.filter((l) => l.status).length;
  const asPlanned = main.filter((l) => l.status === "as-planned").length;
  const proteinHits = Math.min(servings, new Set(main.filter((l) => l.status !== "skipped" && (l.proteinG ?? 0) >= 25).map((l) => l.slot)).size);
  return { asPlanned, answered, proteinHits, proteinServings: servings, pct: answered ? Math.round((asPlanned / answered) * 100) : null };
}

/** The day plan's chosen meal per slot (first option plus its portion extras), for the checks. */
export function plannedFrom(rows: { key: string; options: { id: number; title: string; carbsG: number | null; proteinG: number | null }[]; extras: { label: string; carbsG: number; proteinG: number }[] }[]): (PlannedMeal & { alternatives: { id: number; title: string; carbsG: number | null; proteinG: number | null }[] })[] {
  return rows.flatMap((r) => {
    if (!(CHECK_SLOTS as string[]).includes(r.key) || !r.options.length) return [];
    const o = r.options[0];
    const extra = r.extras.map((e) => e.label.replace(/^\+\s*/, "")).filter(Boolean);
    return [{
      slot: r.key as CheckSlot, menuItemId: o.id,
      title: extra.length ? `${o.title} (${extra.join(", ")})` : o.title,
      carbsG: Math.max(0, (o.carbsG ?? 0) + r.extras.reduce((t, e) => t + e.carbsG, 0)),
      proteinG: Math.max(0, (o.proteinG ?? 0) + r.extras.reduce((t, e) => t + e.proteinG, 0)),
      alternatives: r.options.slice(1),
    }];
  });
}
