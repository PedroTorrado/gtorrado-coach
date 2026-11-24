/** Meals GT logs on the Food tab. */
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { TZ } from "./env";
import type { Meal, MealSlot } from "./meals-list";

export * from "./meals-list";

const hhmm = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

export async function mealsOn(date: string): Promise<Meal[]> {
  const rows = await db().select().from(schema.mealLogs).where(eq(schema.mealLogs.date, date)).orderBy(asc(schema.mealLogs.createdAt)).catch(() => []);
  return rows.map((r) => ({ id: r.id, date: r.date, slot: r.slot as MealSlot, title: r.title, details: r.details, carbsG: r.carbsG, proteinG: r.proteinG, time: hhmm(r.createdAt) }));
}

export async function addMeal(m: { date: string; slot: MealSlot; title: string; details?: string | null; carbsG?: number | null; proteinG?: number | null }) {
  const [row] = await db().insert(schema.mealLogs).values({ date: m.date, slot: m.slot, title: m.title, details: m.details || null, carbsG: m.carbsG ?? null, proteinG: m.proteinG ?? null }).returning({ id: schema.mealLogs.id });
  return row.id;
}

export async function deleteMeal(id: number, date: string) {
  await db().delete(schema.mealLogs).where(and(eq(schema.mealLogs.id, id), eq(schema.mealLogs.date, date)));
}
