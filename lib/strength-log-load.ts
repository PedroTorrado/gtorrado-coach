/** Loads done strength sessions (with GT's check-ins) for the Strength tab, and saves check-ins. */
import { and, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "./dates";
import { activities, activityDetails, type ActivitySummary } from "./garmin";
import { setSetting } from "./settings";
import { detectSwap, PLAN_EXERCISES } from "./coach/substitutions";
import { notesFor, type NoteView } from "./session-notes";
import { defaultSession, toExercise, typeOfTitle } from "./strength-templates";
import { hevyOverrides, hevyWorkoutsOn, loggedFrom, syncHevyIfStale } from "./hevy/api";
import { gymRows } from "./hevy/format";
import { hevyNames } from "./hevy/names";
import { plannedVsDone, type VsPlan } from "./hevy/match";
import { parseSession as parseHevy } from "./strength-coach";
import { buildLogged, EMPTY_CHECKIN, parseCheckIn, reviewLogged, type CheckIn, type LoggedSession, type Review } from "./strength-log";

export type LoggedView = {
  session: LoggedSession; checkIn: CheckIn; review: Review; saved: boolean;
  /** Structured notes on this session (C2), newest first. */
  notes: NoteView[];
  /** The plan's exercises for this kind of session and every exercise GT has logged lately, for the swap pickers. */
  planned: string[]; loggedNames: string[];
  suggestedSwap: { planned: string; done: string } | null;
  /** H1: the plan for this session against what Hevy logged, exercise by exercise (Hevy sessions only). */
  vsPlan: VsPlan | null;
  /** The Hevy workout this check-in belongs to, when the Hevy API is on. */
  hevyId: string | null;
};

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
  await syncHevyIfStale().catch(() => null);
  const [checkIns, notes, hevy, overrides] = await Promise.all([
    getCheckIns(picked.map(day)), notesFor({ dates: picked.map(day) }),
    hevyWorkoutsOn(picked.map(day)).catch(() => ({} as Awaited<ReturnType<typeof hevyWorkoutsOn>>)),
    hevyOverrides().catch(() => ({} as Record<string, string>)),
  ]);
  // Every exercise GT has logged in the last 12 weeks, most recent first: the "did instead" list.
  const recentNames = [...new Set(history.flatMap((h) => parseHevy(h)?.exercises.map((e) => e.name) ?? []))];
  return Promise.all(picked.map(async (a) => {
    const det = a.description ? null : await activityDetails(a.id).catch(() => null);
    const sets = (det?.details as { exercise_sets?: [] } | null)?.exercise_sets ?? null;
    const session = buildLogged(a, history, sets, runs);
    // The Hevy API's copy wins when there is one: exact names, Hevy's order, every set.
    const hw = hevy[session.date];
    if (hw) {
      session.exercises = loggedFrom(hw).map((e) => ({ name: e.name, sets: e.sets, change: session.exercises.find((x) => x.name === e.name)?.change ?? null }));
      session.source = "hevy";
    }
    const c = checkIns[session.date];
    const type = typeOfTitle(session.title);
    const items = type ? defaultSession(type).items : [];
    const planItems = items.map((i) => i.raw);
    const logged = session.exercises.map((e) => e.name);
    const planEx = items.map((i) => toExercise(i, []));
    const vsPlan = session.source === "hevy" && planEx.length ? plannedVsDone(gymRows(planEx, hevyNames(planEx, overrides, recentNames)), session.exercises) : null;
    const planned = [...new Set(planItems.map((r) => PLAN_EXERCISES.find((p) => p.match.test(r))?.name).filter((x): x is string => Boolean(x)))];
    return {
      session, checkIn: c ?? EMPTY_CHECKIN, review: reviewLogged(session, c ?? EMPTY_CHECKIN), saved: !!c,
      notes: notes.filter((n) => n.sessionRef === `strength:${session.date}`),
      planned: planned.length ? planned : PLAN_EXERCISES.map((p) => p.name),
      loggedNames: [...new Set([...logged, ...recentNames])],
      suggestedSwap: vsPlan?.swap ?? (session.source === "hevy" ? detectSwap(planItems, logged) : null),
      vsPlan, hevyId: hw?.rowId ?? c?.hevyId ?? null,
    };
  }));
}
