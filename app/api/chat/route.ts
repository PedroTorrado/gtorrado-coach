import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { newConversation, runTurn } from "@/lib/ai/chat";
import { aiEnabled } from "@/lib/ai/flag";

export const maxDuration = 300;

const Body = z.object({
  conversationId: z.number().int().positive().nullable().optional(),
  message: z.string().min(1).max(4000),
  tab: z.string().max(30).nullable().optional(),
});

export async function POST(req: NextRequest) {
  if (!aiEnabled()) return NextResponse.json({ error: "The coach chat is not switched on yet" }, { status: 503 });
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { message, tab } = parsed.data;
  const conversationId = parsed.data.conversationId ?? (await newConversation());
  try {
    const result = await runTurn(conversationId, message, tab ?? null);
    return NextResponse.json({ conversationId, ...result });
  } catch (e) {
    console.error("chat", e);
    return NextResponse.json({ conversationId, error: e instanceof Error ? e.message : "Something went wrong" }, { status: 500 });
  }
}
