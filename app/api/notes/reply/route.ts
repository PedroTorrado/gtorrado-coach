import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addReply } from "@/lib/replies";

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  code: z.string().min(1).max(120),
  note: z.string().min(1).max(1000),
  reply: z.string().trim().min(1).max(1000),
});

export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const row = await addReply(p.data.date, p.data.code, p.data.note, p.data.reply);
  return NextResponse.json({ ok: true, response: row.response, resolved: row.resolved });
}
