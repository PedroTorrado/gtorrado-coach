import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { isSupplement, setTaken } from "@/lib/supplements";

const Body = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), item: z.string(), taken: z.boolean() });

export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success || !isSupplement(p.data.item)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  // Today and the past week only, so a stray tap can't log the future.
  if (p.data.date > today || p.data.date < addDays(today, -7)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  await setTaken(p.data.date, p.data.item, p.data.taken);
  return NextResponse.json({ ok: true });
}
