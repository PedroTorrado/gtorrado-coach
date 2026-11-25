/** Shared by the server and the meal form, so it imports nothing server-only. */
export const MEAL_SLOTS = [
  { key: "breakfast", label: "Breakfast" },
  { key: "lunch", label: "Lunch" },
  { key: "snack", label: "Snack" },
  { key: "dinner", label: "Dinner" },
  { key: "fuel", label: "Run fuel" }, // before and during runs: bagel, gels, Lucozade
  { key: "drink", label: "Drinks" }, // coffee, kefir drink, beer, wine
] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number]["key"];
/** The four meals the day is planned around; fuel and drinks are logged but not planned as meals. */
export type MainSlot = "breakfast" | "lunch" | "snack" | "dinner";
export const isMealSlot = (k: string): k is MealSlot => MEAL_SLOTS.some((s) => s.key === k);
export const slotLabel = (k: string) => MEAL_SLOTS.find((s) => s.key === k)?.label ?? k;

export type Nutrition = { carbsG: number | null; proteinG: number | null; fatG: number | null; kcal: number | null };
export type Meal = Nutrition & { id: number; date: string; slot: MealSlot; title: string; details: string | null; time: string; menuItemId: number | null };
export type MenuItem = Nutrition & { id: number; slot: MealSlot | null; title: string; details: string | null };

/** "75 g carbs · 30 g protein · 520 kcal", skipping what's unknown. */
export function nutritionLine(n: Partial<Nutrition>): string {
  return [n.carbsG != null && `${n.carbsG} g carbs`, n.proteinG != null && `${n.proteinG} g protein`, n.fatG != null && `${n.fatG} g fat`, n.kcal != null && `${n.kcal} kcal`].filter(Boolean).join(" · ");
}
