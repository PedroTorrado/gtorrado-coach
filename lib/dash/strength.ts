/** Strength dashboard: sessions per week vs the plan, key lifts from the Hevy descriptions, and rule-based notes. */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "../dates";
import { activities, type ActivitySummary } from "../garmin";
import { byPriority, type Insight } from "../insights";
import { isQuality } from "../runna";
import { inWeek, lastWeeks, shortDate, weekdayShort } from "../weeks";

export const KEY_LIFTS = [
  { key: "squat", label: "Squat", match: /^squat \(barbell\)/i },
  { key: "bench", label: "Bench press", match: /^bench press \(barbell\)/i },
] as const;

export type LiftPoint = { date: string; topKg: number; reps: number };
export type GymEvent = { date: string; title: string };

export type StrengthDash = {
  today: string;
  weeks: { start: string; label: string; done: number; planned: number }[];
  thisWeek: { done: number; planned: number; next: GymEvent | null };
  last4: { done: number; planned: number };
  lifts: { key: string; label: string; points: LiftPoint[] }[];
  watchOnly: number; // sessions recorded on the watch without Hevy details
  notes: Insight[];
};

/**
 * Top set of one exercise line from a hevy2garmin description. Two formats exist:
 *   "• Squat (Barbell): 20×12, 60×8, 80×5, 60×8"   and   "• Squat (Barbell): 3 sets · 80.0kg × 12"
 */
export function topSet(description: string, match: RegExp): { kg: number; reps: number } | null {
  for (const raw of description.split("\n")) {
    const line = raw.replace(/^[•\-\s]+/, "");
    if (!match.test(line)) continue;
    const rest = line.slice(line.indexOf(":") + 1);
    const sets = [...rest.matchAll(/(\d+(?:\.\d+)?)\s*(?:kg)?\s*×\s*(\d+)/g)].map((m) => ({ kg: Number(m[1]), reps: Number(m[2]) }));
    if (!sets.length) return null;
    return sets.reduce((best, s) => (s.kg > best.kg || (s.kg === best.kg && s.reps > best.reps) ? s : best));
  }
  return null;
}

const day = (a: ActivitySummary) => (a.start_local ?? "").slice(0, 10);

export function buildStrength(today: string, acts: ActivitySummary[], gym: GymEvent[], runPlan: { date: string; kind: string; title: string }[]): StrengthDash {
  const sessions = acts.filter((a) => (a.type ?? "").includes("strength"));
  const weeks = lastWeeks(today, 12).map((start) => ({
    start, label: shortDate(start),
    done: new Set(sessions.filter((s) => inWeek(start, day(s))).map(day)).size,
    planned: gym.filter((g) => inWeek(start, g.date)).length,
  }));
  const cur = weeks[weeks.length - 1];
  const last4w = weeks.slice(-5, -1);
  const lifts = KEY_LIFTS.map((l) => ({
    key: l.key, label: l.label,
    points: sessions
      .map((s) => ({ s, t: s.description ? topSet(s.description, l.match) : null }))
      .filter((x): x is { s: ActivitySummary; t: { kg: number; reps: number } } => x.t !== null)
      .map(({ s, t }) => ({ date: day(s), topKg: t.kg, reps: t.reps }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  }));
  const next = gym.find((g) => g.date >= today && !sessions.some((s) => day(s) === g.date)) ?? null;
  const dash: StrengthDash = {
    today, weeks,
    thisWeek: { done: cur.done, planned: cur.planned, next },
    last4: { done: last4w.reduce((s, w) => s + w.done, 0), planned: last4w.reduce((s, w) => s + w.planned, 0) },
    lifts,
    watchOnly: sessions.filter((s) => !s.description && day(s) >= lastWeeks(today, 4)[0]).length,
    notes: [],
  };
  dash.notes = strengthNotes(dash, gym, runPlan);
  return dash;
}

export function strengthNotes(d: StrengthDash, gym: GymEvent[], runPlan: { date: string; kind: string; title: string }[]): Insight[] {
  const out: Insight[] = [];
  if (d.last4.planned > 0) {
    const pct = d.last4.done / d.last4.planned;
    out.push(pct >= 0.85
      ? { code: "gym-consistency", level: "good", text: `${d.last4.done} of ${d.last4.planned} planned gym sessions done in the last 4 weeks. That's what protects you from injury as mileage climbs.` }
      : { code: "gym-consistency", level: "watch", text: `${d.last4.done} of ${d.last4.planned} planned gym sessions done in the last 4 weeks. If time is tight, keep the lower-body session and drop upper.` });
  }

  // A heavy leg day the day before a long run or quality session.
  for (const g of gym.filter((x) => x.date >= d.today && x.date <= addDays(d.today, 7))) {
    const nextDay = runPlan.find((r) => r.date === addDays(g.date, 1) && (r.kind === "long" || isQuality(r.kind)));
    if (nextDay && /lower|leg|full/i.test(g.title)) {
      out.push({ code: `gym-before-key-${g.date}`, level: "watch", text: `${g.title} on ${weekdayShort(g.date)} is the day before ${nextDay.title}. Keep it light (2 sets, no failure) or move it after the run.` });
    }
  }

  for (const l of d.lifts) {
    if (l.points.length < 2) continue;
    const first = l.points[0], last = l.points[l.points.length - 1];
    if (last.topKg > first.topKg) out.push({ code: `gym-${l.key}-up`, level: "good", text: `${l.label} top set up from ${first.topKg} kg to ${last.topKg} kg since ${shortDate(first.date)}.` });
    else out.push({ code: `gym-${l.key}-flat`, level: "info", text: `${l.label} top set holding at ${last.topKg} kg × ${last.reps}. During marathon build-up, holding strength is the goal; adding weight is a bonus.` });
  }

  if (d.watchOnly > 0) {
    out.push({ code: "gym-watch-only", level: "info", text: `${d.watchOnly} gym session${d.watchOnly > 1 ? "s" : ""} in the last 4 weeks came only from the watch, without the Hevy sets, so they're missing from the lift charts.` });
  }
  if (d.thisWeek.next) {
    out.push({ code: "gym-next", level: "info", text: `Next gym session: ${d.thisWeek.next.title}, ${weekdayShort(d.thisWeek.next.date)} ${shortDate(d.thisWeek.next.date)}.` });
  }
  return byPriority(out);
}

export async function getStrength(today = londonDate()): Promise<StrengthDash> {
  const from = lastWeeks(today, 12)[0];
  const to = addDays(today, 14);
  const [acts, gym, runPlan] = await Promise.all([
    activities(from, today, "strength", 200).catch(() => [] as ActivitySummary[]),
    db().select({ date: schema.calendarEvents.startDate, title: schema.calendarEvents.title }).from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.calendar, "strength"), gte(schema.calendarEvents.startDate, from), lte(schema.calendarEvents.startDate, to)))
      .orderBy(asc(schema.calendarEvents.startDate)),
    db().select({ date: schema.runnaSessions.date, kind: schema.runnaSessions.kind, title: schema.runnaSessions.title }).from(schema.runnaSessions)
      .where(and(gte(schema.runnaSessions.date, today), lte(schema.runnaSessions.date, to))),
  ]);
  return buildStrength(today, acts, gym, runPlan);
}
