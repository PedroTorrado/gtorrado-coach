import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addMenuItem, deleteMenuItem, isMealSlot, menu } from "@/lib/meals";

const Grams = z.number().int().min(0).max(1000).nullable().optional();
const Add = z.object({ slot: z.string().nullable(), title: z.string().trim().min(1).max(200), details: z.string().trim().max(1000).nullable().optional(), carbsG: Grams, proteinG: Grams, fatG: Grams, kcal: z.number().int().min(0).max(5000).nullable().optional() });

export async function GET() {
  return NextResponse.json(await menu());
}

export async function POST(req: NextRequest) {
  const p = Add.safeParse(await req.json().catch(() => null));
  if (!p.success || (p.data.slot !== null && !isMealSlot(p.data.slot))) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const id = await addMenuItem({ ...p.data, slot: p.data.slot });
  return NextResponse.json({ ok: true, id });
}

export async function DELETE(req: NextRequest) {
  const p = z.object({ id: z.number().int() }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  await deleteMenuItem(p.data.id);
  return NextResponse.json({ ok: true });
}
