import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { saveSweatTest } from "@/lib/food/load";
import { sweatRate } from "@/lib/food/sweat";

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), activityId: z.number().int().nullable(),
  beforeKg: z.number().min(40).max(150), afterKg: z.number().min(40).max(150), fluidMl: z.number().int().min(0).max(3000),
  minutes: z.number().int().min(30).max(300), tempC: z.number().min(-20).max(45).nullable(),
});

/** N5: save a sweat-rate test. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  if (p.data.date > today || p.data.date < addDays(today, -7)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  const rate = sweatRate(p.data);
  if (rate === null) return NextResponse.json({ error: "Those numbers don't add up: check the weights." }, { status: 400 });
  await saveSweatTest({ ...p.data, rateLph: rate });
  return NextResponse.json({ ok: true, rate });
}
