/** Daily supplements GT ticks off: multivitamin, vitamin D, creatine. */
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

import { SUPPLEMENTS, type SupplementKey } from "./supplements-list";

export { SUPPLEMENTS, type SupplementKey };
export const isSupplement = (k: string): k is SupplementKey => SUPPLEMENTS.some((s) => s.key === k);

/** { "2026-11-24": ["creatine", ...] } for the given dates. */
export async function takenOn(dates: string[]): Promise<Record<string, string[]>> {
  if (!dates.length) return {};
  const rows = await db().select().from(schema.supplementLogs).where(inArray(schema.supplementLogs.date, dates)).catch(() => []);
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.date] ??= []).push(r.item);
  return out;
}

export async function setTaken(date: string, item: SupplementKey, taken: boolean) {
  if (taken) await db().insert(schema.supplementLogs).values({ date, item }).onConflictDoNothing();
  else await db().delete(schema.supplementLogs).where(and(eq(schema.supplementLogs.date, date), eq(schema.supplementLogs.item, item)));
}
