import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { db, schema } from "@/db";

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slot: z.enum(["breakfast", "lunch", "snack", "dinner"]),
  answer: z.enum(["as-planned", "skipped"]),
  meal: z.object({ title: z.string().max(200), carbsG: z.number().int().min(0).max(1000), proteinG: z.number().int().min(0).max(300), menuItemId: z.number().int().nullable() }).optional(),
});

/** N1: "as planned?" → Yes logs the planned meal's macros; Skip records the skip. (Swap logs through the Food tab.) */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { date, slot, answer, meal } = p.data;
  const today = londonDate();
  if (date > today || date < addDays(today, -2)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  if (answer === "as-planned" && !meal) return NextResponse.json({ error: "meal missing" }, { status: 400 });
  await db().insert(schema.mealLogs).values(answer === "as-planned"
    ? { date, slot, title: meal!.title, carbsG: meal!.carbsG, proteinG: meal!.proteinG, menuItemId: meal!.menuItemId, planStatus: "as-planned" }
    : { date, slot, title: "Skipped", planStatus: "skipped" });
  return NextResponse.json({ ok: true });
}
