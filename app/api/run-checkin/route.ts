import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { saveRunCheckIn } from "@/lib/loops/load";
import { EMPTY_RUN_CHECKIN, openQuestions } from "@/lib/loops/run-checkin";

const Body = z.object({
  activityId: z.number().int(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), title: z.string().max(200),
  kind: z.string().max(20).nullable(), minutes: z.number().min(0).max(600).nullable(), km: z.number().min(0).max(100).nullable(),
  checkIn: z.object({
    rpe: z.number().int().min(1).max(10).nullable(), legs: z.enum(["fresh", "ok", "heavy"]).nullable(),
    fuel: z.enum(["none", "gel", "drink", "both"]).nullable(), fuelG: z.number().int().min(0).max(400).nullable(), gut: z.number().int().min(0).max(10).nullable(),
    shoe: z.string().max(60).nullable(), backpack: z.boolean().nullable(),
    niggle: z.enum(["none", "little", "yes"]).nullable(), niggleWhere: z.string().max(120), changesGait: z.boolean().nullable(), product: z.string().max(40).nullable().optional(),
  }),
});

/** C6: save GT's check-in on a run. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  if (p.data.date > today || p.data.date < addDays(today, -14)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  const c = { ...EMPTY_RUN_CHECKIN, ...p.data.checkIn };
  await saveRunCheckIn({ activityId: p.data.activityId, date: p.data.date, kind: p.data.kind, minutes: p.data.minutes, km: p.data.km, c: { ...c, title: p.data.title } as typeof c });
  return NextResponse.json({ ok: true, open: openQuestions(c) });
}
