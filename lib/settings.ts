import { eq, lt, sql as dsql } from "drizzle-orm";
import { db, schema } from "@/db";

export async function getSetting(key: string): Promise<string | null> {
  const rows = await db().select().from(schema.settings).where(eq(schema.settings.key, key));
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db().insert(schema.settings).values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: dsql`now()` } });
}

/**
 * A lease held for `ms`: true if taken. One atomic statement, so two server instances can't both take it.
 * Release with releaseLease (an empty value is older than any time).
 */
export async function takeLease(key: string, ms: number): Promise<boolean> {
  const now = new Date();
  const rows = await db().insert(schema.settings).values({ key, value: now.toISOString() })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: { value: now.toISOString(), updatedAt: dsql`now()` },
      setWhere: lt(schema.settings.value, new Date(now.getTime() - ms).toISOString()),
    })
    .returning({ key: schema.settings.key });
  return rows.length > 0;
}

export async function releaseLease(key: string): Promise<void> {
  await setSetting(key, "");
}
