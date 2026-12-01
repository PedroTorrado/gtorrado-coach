import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { saveLoopSettings } from "@/lib/loops/load";

const Min = z.number().int().min(0).max(1439).nullable().optional();
const Body = z.object({
  recoveryWeeks: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60).optional(),
  timing: z.object({ weekdayWake: Min, weekendWake: Min, bedtime: Min }).optional(),
  mealChecks: z.enum(["each-meal", "recap", "off"]).optional(),
  shoeStartKm: z.record(z.string().max(60), z.number().min(0).max(3000)).optional(),
});

/** Phase 3 settings: recovery weeks, timing overrides, meal-check mode, shoe km. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  return NextResponse.json({ ok: true, settings: await saveLoopSettings(p.data) });
}
