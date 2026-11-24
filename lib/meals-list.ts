/** Shared by the server and the meal form, so it imports nothing server-only. */
export const MEAL_SLOTS = [
  { key: "breakfast", label: "Breakfast" },
  { key: "lunch", label: "Lunch" },
  { key: "snack", label: "Snack" },
  { key: "dinner", label: "Dinner" },
] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number]["key"];
export const isMealSlot = (k: string): k is MealSlot => MEAL_SLOTS.some((s) => s.key === k);
export const slotLabel = (k: string) => MEAL_SLOTS.find((s) => s.key === k)?.label ?? k;

export type Meal = { id: number; date: string; slot: MealSlot; title: string; details: string | null; carbsG: number | null; proteinG: number | null; time: string };
