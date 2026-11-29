/** Loads done strength sessions (with GT's check-ins) for the Strength tab, and saves check-ins. */
import { and, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "./dates";
import { activities, activityDetails, type ActivitySummary } from "./garmin";
import { setSetting } from "./settings";
import { buildLogged, EMPTY_CHECKIN, parseCheckIn, reviewLogged, type CheckIn, type LoggedSession, type Review } from "./strength-log";

export type LoggedView = { session: LoggedSession; checkIn: CheckIn; review: Review; saved: boolean };

const KEY = (date: string) => `strength_checkin:${date}`;
const day = (a: ActivitySummary) => (a.start_local ?? "").slice(0, 10);

export async function getCheckIns(dates: string[]): Promise<Record<string, CheckIn>> {
  if (!dates.length) return {};
  const rows = await db().select().from(schema.settings).where(inArray(schema.settings.key, dates.map(KEY))).catch(() => []);
  const out: Record<string, CheckIn> = {};
  for (const r of rows) { const c = parseCheckIn(r.value); if (c) out[r.key.slice(KEY("").length)] = c; }
  return out;
}

export async function saveCheckIn(date: string, c: CheckIn) {
  await setSetting(KEY(date), JSON.stringify(c));
}

/** Done sessions from `days` back to today, newest first: one per day (the one with the Hevy sets if there are two). */
export async function getLoggedSessions(today = londonDate(), days = 14, only?: string): Promise<LoggedView[]> {
  const from = only ?? addDays(today, -days), to = only ?? today;
  const [history, runs] = await Promise.all([
    activities(addDays(from, -84), to, "strength", 300).catch(() => [] as ActivitySummary[]),
    db().select({ date: schema.runnaSessions.date, kind: schema.runnaSessions.kind, title: schema.runnaSessions.title }).from(schema.runnaSessions)
      .where(and(gte(schema.runnaSessions.date, from), lte(schema.runnaSessions.date, addDays(to, 7)))).catch(() => []),
  ]);
  const picked: ActivitySummary[] = [];
  for (const a of history.filter((x) => day(x) >= from && day(x) <= to)) {
    const i = picked.findIndex((p) => day(p) === day(a));
    if (i < 0) picked.push(a); else if (a.description && !picked[i].description) picked[i] = a;
  }
  const checkIns = await getCheckIns(picked.map(day));
  return Promise.all(picked.map(async (a) => {
    const det = a.description ? null : await activityDetails(a.id).catch(() => null);
    const sets = (det?.details as { exercise_sets?: [] } | null)?.exercise_sets ?? null;
    const session = buildLogged(a, history, sets, runs);
    const c = checkIns[session.date];
    return { session, checkIn: c ?? EMPTY_CHECKIN, review: reviewLogged(session, c ?? EMPTY_CHECKIN), saved: !!c };
  }));
}
