import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { londonDate } from "@/lib/dates";
import { drinksOn, logDrink } from "@/lib/food/load";

const Body = z.object({ kind: z.enum(["coffee", "alcohol"]), undo: z.boolean().optional() });

/** N8: one tap per coffee or drink (undo removes the last one today). */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  await logDrink(today, p.data.kind, p.data.undo);
  return NextResponse.json({ ok: true, ...(await drinksOn(today)) });
}
