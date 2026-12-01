/** Meals GT logs on the Food tab. */
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { TZ } from "./env";
import type { Meal, MealSlot, MenuItem, Nutrition } from "./meals-list";

export * from "./meals-list";

const hhmm = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

export async function mealsOn(date: string): Promise<Meal[]> {
  const rows = await db().select().from(schema.mealLogs).where(eq(schema.mealLogs.date, date)).orderBy(asc(schema.mealLogs.createdAt)).catch(() => []);
  return rows.map((r) => ({ id: r.id, date: r.date, slot: r.slot as MealSlot, title: r.title, details: r.details, carbsG: r.carbsG, proteinG: r.proteinG, fatG: r.fatG, kcal: r.kcal, menuItemId: r.menuItemId, time: hhmm(r.createdAt) }));
}

type NewMeal = Partial<Nutrition> & { date: string; slot: MealSlot; title: string; details?: string | null; menuItemId?: number | null; saveToMenu?: boolean; planStatus?: "swapped" };

const n = (m: Partial<Nutrition>) => ({ carbsG: m.carbsG ?? null, proteinG: m.proteinG ?? null, fatG: m.fatG ?? null, kcal: m.kcal ?? null });

/** Log a meal. saveToMenu also adds it to "My menu" for next time (unless it came from the menu). */
export async function addMeal(m: NewMeal) {
  let menuItemId = m.menuItemId ?? null;
  if (m.saveToMenu && !menuItemId) menuItemId = await addMenuItem({ slot: m.slot, title: m.title, details: m.details, ...n(m) });
  const [row] = await db().insert(schema.mealLogs).values({ date: m.date, slot: m.slot, title: m.title, details: m.details || null, ...n(m), menuItemId, planStatus: m.planStatus ?? null }).returning({ id: schema.mealLogs.id });
  return row.id;
}

export async function menu(): Promise<MenuItem[]> {
  const rows = await db().select().from(schema.menuItems).orderBy(sql`${schema.menuItems.kcal} desc nulls last`, asc(schema.menuItems.title)) // full meals first, extras last.catch(() => []);
  return rows.map((r) => ({ id: r.id, slot: (r.slot as MealSlot | null) ?? null, title: r.title, details: r.details, carbsG: r.carbsG, proteinG: r.proteinG, fatG: r.fatG, kcal: r.kcal }));
}

export async function addMenuItem(m: Partial<Nutrition> & { slot: MealSlot | null; title: string; details?: string | null }) {
  const [row] = await db().insert(schema.menuItems).values({ slot: m.slot, title: m.title, details: m.details || null, ...n(m) }).returning({ id: schema.menuItems.id });
  return row.id;
}

export async function deleteMenuItem(id: number) {
  await db().delete(schema.menuItems).where(eq(schema.menuItems.id, id));
}

export async function deleteMeal(id: number, date: string) {
  await db().delete(schema.mealLogs).where(and(eq(schema.mealLogs.id, id), eq(schema.mealLogs.date, date)));
}
