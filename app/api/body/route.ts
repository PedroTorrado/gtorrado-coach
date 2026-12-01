import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { addBodyEntry } from "@/lib/loops/load";

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), source: z.enum(["gym", "inbody", "manual"]),
  weightKg: z.number().min(40).max(150).nullable(), muscleKg: z.number().min(15).max(80).nullable().optional(),
  fatPct: z.number().min(3).max(50).nullable().optional(), waistCm: z.number().min(50).max(150).nullable().optional(),
});

/** N2: a weigh-in (gym scale) or an InBody scan. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  if (p.data.date > today || p.data.date < addDays(today, -60)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  await addBodyEntry(p.data);
  return NextResponse.json({ ok: true });
}
