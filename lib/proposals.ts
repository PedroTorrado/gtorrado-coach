/**
 * Proposals: every change the coach suggests, shown as an Accept / Edit / Decline card. Nothing changes the plan
 * (or the knowledge docs) until GT taps. Accepted plan changes are read back by the planners.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

export type Proposal = typeof schema.proposals.$inferSelect;
export type ProposalView = Pick<Proposal, "id" | "type" | "date" | "title" | "body" | "payload" | "status" | "runnaDone" | "dedupeKey">;

export async function createProposal(p: { type: string; date: string | null; dedupeKey: string; title: string; body?: string | null; payload?: Record<string, unknown> }): Promise<ProposalView> {
  const rows = await db().insert(schema.proposals).values({ ...p, body: p.body ?? null, payload: p.payload ?? {} })
    .onConflictDoNothing({ target: schema.proposals.dedupeKey }).returning();
  if (rows[0]) return rows[0];
  return (await db().select().from(schema.proposals).where(eq(schema.proposals.dedupeKey, p.dedupeKey)))[0];
}

export async function pendingProposals(): Promise<ProposalView[]> {
  return db().select().from(schema.proposals).where(eq(schema.proposals.status, "pending")).orderBy(desc(schema.proposals.createdAt)).catch(() => []);
}

export async function proposalsByKeys(keys: string[]): Promise<ProposalView[]> {
  if (!keys.length) return [];
  return db().select().from(schema.proposals).where(inArray(schema.proposals.dedupeKey, keys)).catch(() => []);
}

export type Decision = "accept" | "edit" | "decline";

/** GT's tap. An edit carries GT's changes, merged into the payload, and counts as accepted. */
export async function decide(id: number, d: Decision, edit?: Record<string, unknown>): Promise<ProposalView | null> {
  const [cur] = await db().select().from(schema.proposals).where(eq(schema.proposals.id, id));
  if (!cur || cur.status !== "pending") return cur ?? null;
  const status = d === "accept" ? "accepted" : d === "edit" ? "edited" : "declined";
  const payload = d === "edit" && edit ? { ...cur.payload, ...edit } : cur.payload;
  const [row] = await db().update(schema.proposals).set({ status, payload, decidedAt: new Date() }).where(eq(schema.proposals.id, id)).returning();
  if (row && status !== "declined") await apply(row).catch(() => {});
  return row;
}

/** What an accepted card changes in the app. Runna changes are GT's to make in Runna (the card says what). */
async function apply(p: Proposal) {
  if (p.type === "carbs") {
    // N2: move easy and rest days' carbs by delta g/kg (never quality or long-run days).
    const { getTargets, saveTargets } = await import("./targets");
    const t = await getTargets();
    const delta = Number(p.payload.delta) || 0;
    const types = (Array.isArray(p.payload.dayTypes) ? p.payload.dayTypes : ["easy", "rest"]).filter((x): x is "easy" | "rest" => x === "easy" || x === "rest");
    const carbs = { ...t.carbsGPerKg };
    for (const k of types) carbs[k] = [Math.max(3, +(carbs[k][0] + delta).toFixed(1)), Math.max(3, +(carbs[k][1] + delta).toFixed(1))];
    await saveTargets({ carbsGPerKg: carbs });
  }
}

export async function markRunnaDone(id: number, done: boolean) {
  await db().update(schema.proposals).set({ runnaDone: done }).where(eq(schema.proposals.id, id));
}

/** Accepted (or edited) proposals of one type, oldest first: what the planners apply. */
export async function acceptedOfType(type: string): Promise<ProposalView[]> {
  return db().select().from(schema.proposals)
    .where(and(eq(schema.proposals.type, type), inArray(schema.proposals.status, ["accepted", "edited"])))
    .orderBy(schema.proposals.createdAt).catch(() => []);
}
