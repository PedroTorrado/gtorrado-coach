import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDays, londonDate } from "@/lib/dates";
import { PAIN_AREAS } from "@/lib/coach/note-kinds";
import { addNote, notesFor } from "@/lib/session-notes";

const text = z.string().trim().max(2000);
const Note = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("swap"), planned: z.string().trim().min(1).max(120), done: z.string().trim().min(1).max(120), text: text.optional() }),
  z.object({ kind: z.literal("pain"), area: z.enum(PAIN_AREAS), severity: z.number().int().min(0).max(10), changesGait: z.boolean(), text: text.optional() }),
  z.object({ kind: z.literal("question"), text: text.min(1) }),
  z.object({ kind: z.literal("context"), text: text.min(1) }),
]);
const Body = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), sessionRef: z.string().max(80).nullable(), note: Note });

/** Save a structured note; the coach engine answers it (and may add a proposal card). */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const today = londonDate();
  if (p.data.date > addDays(today, 14) || p.data.date < addDays(today, -60)) return NextResponse.json({ error: "date out of range" }, { status: 400 });
  return NextResponse.json({ ok: true, note: await addNote(p.data.date, p.data.sessionRef, p.data.note) });
}

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get("ref");
  if (!ref) return NextResponse.json({ error: "ref required" }, { status: 400 });
  return NextResponse.json({ notes: await notesFor({ sessionRef: ref }) });
}
