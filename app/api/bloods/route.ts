import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { londonDate } from "@/lib/dates";
import { saveBloods } from "@/lib/food/load";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.object({ done: z.boolean().optional(), due: Day.nullable().optional() });

/** N9: mark the bloods done (next due in 12 weeks) or move the due date. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  if (p.data.done) {
    const next = new Date(Date.parse(`${today}T12:00:00Z`) + 84 * 864e5).toISOString().slice(0, 10);
    await saveBloods({ done: today, due: next });
  } else if (p.data.due !== undefined) await saveBloods({ due: p.data.due });
  return NextResponse.json({ ok: true });
}
