import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { splitChoices } from "@/lib/coach/run";

/** ?id=N → that conversation's visible messages; otherwise the 20 most recent conversations. */
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (id) {
    const rows = await db().select({ role: schema.messages.role, display: schema.messages.display })
      .from(schema.messages).where(and(eq(schema.messages.conversationId, id), isNotNull(schema.messages.display)))
      .orderBy(asc(schema.messages.id));
    return NextResponse.json({
      messages: rows.map((m) => (m.role === "assistant" ? { role: m.role, ...splitChoices(m.display!) } : { role: m.role, text: m.display, choices: [] })),
    });
  }
  const list = await db().select().from(schema.conversations).orderBy(desc(schema.conversations.updatedAt)).limit(20);
  return NextResponse.json({ conversations: list });
}
