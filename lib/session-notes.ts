/** Structured notes on sessions and days (C2): saved with the engine's answer, plus a proposal card when the plan should change. */
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { answerNote, type NoteInput } from "./coach/notes";
import { createProposal, proposalsByKeys, type ProposalView } from "./proposals";

export type NoteRow = typeof schema.sessionNotes.$inferSelect;
export type NoteView = Pick<NoteRow, "id" | "date" | "sessionRef" | "kind" | "data" | "text" | "reply" | "status"> & { createdAt: string; proposal: ProposalView | null };

const proposalKey = (n: NoteInput & { kind: "swap" }, date: string) => `swap:${date}:${n.planned.toLowerCase()}->${n.done.toLowerCase()}`;

export async function addNote(date: string, sessionRef: string | null, n: NoteInput): Promise<NoteView> {
  const a = answerNote(n);
  const { kind, ...rest } = n;
  const text = "text" in rest ? (rest.text ?? null) : null;
  const data: Record<string, unknown> = { ...rest, tags: a.tags, severity: a.severity };
  delete data.text;
  const [row] = await db().insert(schema.sessionNotes).values({ date, sessionRef, kind, data, text, reply: a.reply, replySource: "rules", status: a.status }).returning();
  const proposal = a.proposal && n.kind === "swap"
    ? await createProposal({ type: "plan-accessory", date, dedupeKey: proposalKey(n, date), title: a.proposal.title, body: a.proposal.body, payload: a.proposal.payload })
    : null;
  return { ...row, createdAt: row.createdAt.toISOString(), proposal };
}

export async function notesFor(opts: { dates?: string[]; sessionRef?: string }): Promise<NoteView[]> {
  const where = opts.sessionRef ? eq(schema.sessionNotes.sessionRef, opts.sessionRef) : opts.dates?.length ? inArray(schema.sessionNotes.date, opts.dates) : undefined;
  if (!where) return [];
  const rows = await db().select().from(schema.sessionNotes).where(where).orderBy(desc(schema.sessionNotes.createdAt)).catch(() => [] as NoteRow[]);
  const keys = rows.flatMap((r) => (r.kind === "swap" && typeof r.data.planned === "string" && typeof r.data.done === "string"
    ? [proposalKey({ kind: "swap", planned: r.data.planned, done: r.data.done }, r.date)] : []));
  const props = await proposalsByKeys(keys);
  return rows.map((r) => {
    const key = r.kind === "swap" ? proposalKey({ kind: "swap", planned: String(r.data.planned), done: String(r.data.done) }, r.date) : null;
    return { ...r, createdAt: r.createdAt.toISOString(), proposal: props.find((p) => key && p.dedupeKey === key) ?? null };
  });
}

/** Questions waiting for the Sunday check-in (and the Phase 5 chat). */
export async function queuedQuestions(): Promise<NoteView[]> {
  const rows = await db().select().from(schema.sessionNotes).where(and(eq(schema.sessionNotes.kind, "question"), eq(schema.sessionNotes.status, "queued"))).orderBy(desc(schema.sessionNotes.createdAt)).catch(() => [] as NoteRow[]);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), proposal: null }));
}
