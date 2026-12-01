/** U8: what the app-icon badge counts: proposals waiting for a tap, and recent gym sessions with check-in questions open. */
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "./dates";

export async function badgeCount(today = londonDate()): Promise<number> {
  const [proposals, sessions] = await Promise.all([
    db().select({ id: schema.proposals.id }).from(schema.proposals)
      .where(and(eq(schema.proposals.status, "pending"), gte(schema.proposals.createdAt, new Date(Date.now() - 14 * 864e5)))).catch(() => []),
    import("./strength-log-load").then((m) => m.getLoggedSessions(today, 2)).catch(() => []),
  ]);
  const since = addDays(today, -2);
  const QUESTIONS = ["rpe", "feel", "pain", "finished"] as const;
  const checkIns = sessions.filter((v) => v.session.date >= since && QUESTIONS.some((k) => v.checkIn[k] === null)).length;
  return proposals.length + checkIns;
}
