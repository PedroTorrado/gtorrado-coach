import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { londonDate } from "@/lib/dates";
import { answerRecall, markShown } from "@/lib/learn/load";
import { lessonById } from "@/lib/learn/lessons";

const Body = z.union([
  z.object({ action: z.literal("recall"), id: z.string().max(60), answer: z.number().int().min(0).max(5) }),
  z.object({ action: z.literal("read"), id: z.string().max(60) }),
]);

/** Learn: answer a recall question, or open a lesson from the Learn screen (it then gets a recall tomorrow). */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success || !lessonById(p.data.id)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (p.data.action === "read") { await markShown(p.data.id, londonDate()); return NextResponse.json({ ok: true }); }
  const correct = await answerRecall(p.data.id, p.data.answer, londonDate());
  return NextResponse.json({ ok: true, correct });
}
