import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { mapKey } from "@/lib/hevy/names";

const Body = z.object({ plan: z.string().min(1).max(120), hevy: z.string().max(120), templateId: z.string().max(64).nullable().optional() });

/** Settings → Hevy names: GT sets (or clears, with an empty name) the Hevy exercise for a plan exercise. */
export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const key = mapKey(p.data.plan), hevy = p.data.hevy.trim();
  if (!hevy) {
    await db().delete(schema.hevyExerciseMap).where(eq(schema.hevyExerciseMap.planName, key));
    return NextResponse.json({ ok: true, cleared: true });
  }
  const row = { planName: key, hevyTitle: hevy, templateId: p.data.templateId ?? null };
  await db().insert(schema.hevyExerciseMap).values(row).onConflictDoUpdate({ target: schema.hevyExerciseMap.planName, set: { ...row, updatedAt: sql`now()` } });
  return NextResponse.json({ ok: true });
}
