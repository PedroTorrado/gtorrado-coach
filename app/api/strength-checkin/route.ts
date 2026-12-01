import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { getLoggedSessions, saveCheckIn } from "@/lib/strength-log-load";
import { reviewLogged } from "@/lib/strength-log";

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkIn: z.object({
    rpe: z.number().int().min(1).max(10).nullable(),
    feel: z.enum(["strong", "ok", "heavy"]).nullable(),
    pain: z.enum(["none", "little", "yes"]).nullable(),
    painWhere: z.string().max(200),
    finished: z.enum(["all", "most", "short"]).nullable(),
    notes: z.string().max(2000),
  }),
});

/** Save GT's check-in on a done strength session, and send back the coach's updated review. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { date, checkIn } = p.data;
  const today = londonDate();
  if (date > today || date < addDays(today, -60)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  await saveCheckIn(date, checkIn);
  const [v] = await getLoggedSessions(today, 0, date);
  // Link the check-in to the Hevy workout it is about.
  if (v?.hevyId) await saveCheckIn(date, { ...checkIn, hevyId: v.hevyId });
  return NextResponse.json({ ok: true, review: v ? reviewLogged(v.session, checkIn) : null });
}
