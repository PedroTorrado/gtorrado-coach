import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { addMeal, deleteMeal, isMealSlot } from "@/lib/meals";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Grams = z.number().int().min(0).max(1000).nullable().optional();
const Add = z.object({ date: Day, slot: z.string(), title: z.string().trim().min(1).max(200), details: z.string().trim().max(1000).nullable().optional(), carbsG: Grams, proteinG: Grams, fatG: Grams, kcal: z.number().int().min(0).max(5000).nullable().optional(), menuItemId: z.number().int().nullable().optional(), saveToMenu: z.boolean().optional(), planStatus: z.enum(["swapped"]).optional() });
const Del = z.object({ id: z.number().int(), date: Day });

// Today and the past week only, so a stray tap can't log the future.
const inRange = (d: string) => { const t = londonDate(); return d <= t && d >= addDays(t, -7); };

export async function POST(req: NextRequest) {
  const p = Add.safeParse(await req.json().catch(() => null));
  if (!p.success || !isMealSlot(p.data.slot)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (!inRange(p.data.date)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  const id = await addMeal({ ...p.data, slot: p.data.slot });
  return NextResponse.json({ ok: true, id });
}

export async function DELETE(req: NextRequest) {
  const p = Del.safeParse(await req.json().catch(() => null));
  if (!p.success || !inRange(p.data.date)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  await deleteMeal(p.data.id, p.data.date);
  return NextResponse.json({ ok: true });
}
