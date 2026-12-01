import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { decide, markRunnaDone } from "@/lib/proposals";

const Body = z.union([
  z.object({ action: z.enum(["accept", "decline"]) }),
  z.object({ action: z.literal("edit"), edit: z.record(z.string(), z.union([z.string().max(200), z.number()])) }),
  z.object({ action: z.literal("runna-done"), done: z.boolean() }),
]);

/** GT's tap on a proposal card. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!Number.isInteger(id) || !p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (p.data.action === "runna-done") { await markRunnaDone(id, p.data.done); return NextResponse.json({ ok: true }); }
  const row = await decide(id, p.data.action, p.data.action === "edit" ? p.data.edit : undefined);
  return row ? NextResponse.json({ ok: true, proposal: row }) : NextResponse.json({ error: "not found" }, { status: 404 });
}
