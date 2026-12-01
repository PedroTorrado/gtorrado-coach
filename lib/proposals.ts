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
  return row;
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
