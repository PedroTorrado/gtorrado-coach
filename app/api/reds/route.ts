import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { londonDate } from "@/lib/dates";
import { saveReds } from "@/lib/food/load";
import { getMetrics } from "@/lib/metrics";

const A = z.union([z.literal(0), z.literal(1), z.literal(2)]);
const Body = z.object({ answers: z.object({ energy: A, mood: A, sleep: A, libido: A, illness: A, niggles: A }) });

/** N4: the monthly under-fuelling check. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  const v = await saveReds(today, p.data.answers, await getMetrics(today));
  return NextResponse.json({ ok: true, ...v });
}
