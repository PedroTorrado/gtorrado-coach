import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { setTripTime } from "@/lib/loops/load";

const Body = z.object({ key: z.string().min(1).max(200), min: z.number().int().min(0).max(1439) });

/** C3: GT's answer to "what time do you leave?" for a trip with no time in the calendar. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  await setTripTime(p.data.key, p.data.min);
  return NextResponse.json({ ok: true });
}
