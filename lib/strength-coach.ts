/** The strength coach: reviews each Hevy session against the last time, tracks the lifts that matter for a marathoner,
 *  checks the runner's weak links are covered, and looks at how the gym sits with the running. Pure and rule-based. */
import type { ActivitySummary } from "./garmin";
import { addDays } from "./dates";

export type SetRow = { kg: number; reps: number };
export type Exercise = { name: string; sets: SetRow[]; raw: string };
export type Session = { date: string; title: string; exercises: Exercise[] };

const day = (a: ActivitySummary) => (a.start_local ?? "").slice(0, 10);

/** Parse a hevy2garmin description. Two formats: "Squat (Barbell): 20×12, 60×8" and "Squat (Barbell): 3 sets · 80.0kg × 12". */
export function parseSession(a: ActivitySummary): Session | null {
  if (!a.description) return null;
  const exercises: Exercise[] = [];
  for (const raw of a.description.split("\n")) {
    const m = raw.match(/^•\s*([^:]+):\s*(.+)$/);
    if (!m || /^warm up/i.test(m[1])) continue;
    const rest = m[2];
    const multi = rest.match(/(\d+) sets · (\d+(?:\.\d+)?)kg × (\d+)/);
    const sets: SetRow[] = multi
      ? Array.from({ length: Number(multi[1]) }, () => ({ kg: Number(multi[2]), reps: Number(multi[3]) }))
      : [...rest.matchAll(/(?:(\d+(?:\.\d+)?)×)?(\d+)(?=,|$)/g)].map((x) => ({ kg: x[1] ? Number(x[1]) : 0, reps: Number(x[2]) }));
    exercises.push({ name: m[1].trim(), sets: sets.length ? sets : [{ kg: 0, reps: 0 }], raw: rest.trim() });
  }
  return exercises.length ? { date: day(a), title: a.name ?? "Strength", exercises } : null;
}

const top = (e: Exercise) => e.sets.reduce((b, s) => (s.kg > b.kg || (s.kg === b.kg && s.reps > b.reps) ? s : b));
const volume = (e: Exercise) => e.sets.reduce((t, s) => t + (s.kg || 1) * s.reps, 0);
const fmtSet = (s: SetRow, raw = "") => (s.kg ? `${s.kg} kg × ${s.reps}` : s.reps ? `${s.reps} reps` : raw.split(",")[0]);

/** The lifts that carry over to running, in order of importance. */
export const RUNNER_LIFTS = [
  { key: "squat", label: "Squat", match: /^squat \(barbell\)/i, why: "Quads and glutes: what holds your form in the last 10 km." },
  { key: "stepup", label: "Step-up", match: /step.?up|split squat|lunge/i, why: "Single-leg strength: running is one leg at a time." },
  { key: "hipthrust", label: "Hip thrust", match: /hip thrust|glute bridge/i, why: "Glutes drive push-off and protect the knees." },
  { key: "legcurl", label: "Leg curl", match: /leg curl|romanian|rdl/i, why: "Hamstrings: the muscle most often strained in marathon training." },
  { key: "calf", label: "Calf raise", match: /calf raise/i, why: "Calves and Achilles take 2-3x body weight every stride." },
] as const;

/** The runner's weak links: each should be trained at least once a week. */
export const WEAK_LINKS = [
  { key: "single", label: "Single leg", match: /step.?up|split squat|lunge|single.?leg|pistol/i },
  { key: "calves", label: "Calves and Achilles", match: /calf|pogo|hop/i },
  { key: "hips", label: "Hips and adductors", match: /clamshell|band walk|abduction|copenhagen|adductor/i },
  { key: "posterior", label: "Hamstrings and glutes", match: /leg curl|hip thrust|rdl|romanian|deadlift|back extension|hyperextension/i },
  { key: "plyo", label: "Spring (plyometrics)", match: /pogo|box jump|bound|skip|jump/i },
  { key: "core", label: "Core", match: /plank|dead bug|crunch|knee raise|pallof|bird dog/i },
] as const;

export type ExerciseChange = { name: string; now: string; before: string | null; verdict: "up" | "same" | "down" | "new"; next: string };
export type CoachSession = { date: string; title: string; headline: string; changes: ExerciseChange[]; wins: string[]; work: string[] };
export type LiftTrend = { key: string; label: string; why: string; latest: string | null; change: string; tone: "good" | "flat" | "down" | "none"; points: { date: string; kg: number; reps: number }[] };
export type Coverage = { key: string; label: string; done: boolean; last: string | null };
export type RunFit = { timing: { text: string; tone: "good" | "watch" }[]; effect: string | null };
export type StrengthCoach = { last: CoachSession | null; lifts: LiftTrend[]; coverage: Coverage[]; fit: RunFit };

/** Suggest next time's load: all sets at the top weight hit the reps → add weight; otherwise repeat. */
function nextLoad(e: Exercise, lower: boolean): string {
  const t = top(e);
  if (!t.kg && !t.reps) return "Hold a little longer next time.";
  if (!t.kg) return t.reps >= 15 ? "Add a little load or a harder variation." : "Same again, a rep or two more.";
  const atTop = e.sets.filter((s) => s.kg === t.kg);
  const step = lower ? (t.kg >= 60 ? 5 : 2.5) : 2.5;
  return atTop.length >= 2 && atTop.every((s) => s.reps >= t.reps) ? `Try ${t.kg + step} kg next time.` : `Stay at ${t.kg} kg and aim for ${t.reps + 1}-${t.reps + 2} reps.`;
}

export function reviewSession(s: Session, history: Session[]): CoachSession {
  const lowerSession = /lower|full/i.test(s.title);
  const changes: ExerciseChange[] = s.exercises.map((e) => {
    const prev = history.filter((h) => h.date < s.date).reverse().flatMap((h) => h.exercises).find((x) => x.name === e.name);
    const t = top(e);
    const lower = lowerSession && /squat|step|thrust|curl|calf|leg|lunge|deadlift|rdl/i.test(e.name);
    if (!prev) return { name: e.name, now: fmtSet(t, e.raw), before: null, verdict: "new", next: nextLoad(e, lower) };
    const p = top(prev);
    const verdict = t.kg > p.kg || (t.kg === p.kg && t.reps > p.reps) || volume(e) > volume(prev) * 1.05 ? "up"
      : t.kg < p.kg || volume(e) < volume(prev) * 0.9 ? "down" : "same";
    return { name: e.name, now: fmtSet(t, e.raw), before: fmtSet(p, prev.raw), verdict: t.reps === 0 && p.reps === 0 ? "same" : verdict, next: nextLoad(e, lower) };
  });
  const ups = changes.filter((c) => c.verdict === "up"), downs = changes.filter((c) => c.verdict === "down");
  const wins = ups.slice(0, 3).map((c) => `${c.name}: ${c.now}, up from ${c.before}.`);
  const work = downs.slice(0, 2).map((c) => `${c.name}: ${c.now}, down from ${c.before}. ${c.next}`);
  const fresh = changes.filter((c) => c.verdict === "new").length;
  const headline = fresh > changes.length / 2 ? "A new session: today sets your baseline. Next time each lift is compared against it, with a target below."
    : ups.length >= 2 && !downs.length ? `Good session: ${ups.length} lifts moved up and nothing went backwards.`
    : ups.length && downs.length ? `Mixed: ${ups.length} up, ${downs.length} down. Normal in a heavy running week; keep the loads honest.`
    : downs.length ? "A lighter session than last time. Fine in a big running week, but don't let it become the pattern."
    : "Same as last time. Consistent, which is the base; next time nudge one lift up.";
  return { date: s.date, title: s.title, headline, changes, wins, work };
}

export function liftTrends(sessions: Session[], today: string): LiftTrend[] {
  const from = addDays(today, -42);
  return RUNNER_LIFTS.map((l) => {
    const points = sessions.filter((s) => s.date >= from).flatMap((s) => s.exercises.filter((e) => l.match.test(e.name)).map((e) => ({ date: s.date, ...top(e) })));
    if (!points.length) return { key: l.key, label: l.label, why: l.why, latest: null, change: "Not in your sessions yet", tone: "none" as const, points };
    const a = points[0], b = points[points.length - 1];
    if (points.length < 2) return { key: l.key, label: l.label, why: l.why, latest: `${b.kg ? `${b.kg} kg` : "body weight"} × ${b.reps}`, change: "First time logged", tone: "none" as const, points };
    // Compare estimated one-rep max (Epley), so 60×8 → 50×12 reads as a step down, not up.
    const e1 = (x: { kg: number; reps: number }) => (x.kg || 1) * (1 + x.reps / 30);
    const pct = e1(b) / e1(a) - 1;
    const d = b.kg - a.kg, r = b.reps - a.reps;
    const change = d ? `${a.kg}→${b.kg} kg, ${a.reps}→${b.reps} reps` : r ? `${r > 0 ? "+" : ""}${r} reps at ${b.kg} kg` : `Flat for ${points.length} sessions`;
    return { key: l.key, label: l.label, why: l.why, latest: `${b.kg ? `${b.kg} kg` : "body weight"} × ${b.reps}`, change, tone: pct >= 0.02 ? "good" as const : pct <= -0.02 ? "down" as const : "flat" as const, points };
  });
}

export function coverage(sessions: Session[], today: string): Coverage[] {
  const week = sessions.filter((s) => s.date > addDays(today, -7));
  return WEAK_LINKS.map((w) => {
    const hit = [...sessions].reverse().find((s) => s.exercises.some((e) => w.match.test(e.name)));
    return { key: w.key, label: w.label, done: week.some((s) => s.exercises.some((e) => w.match.test(e.name))), last: hit?.date ?? null };
  });
}

/** How the gym sits with the running: leg work the day before a key run, and easy-run HR the day after legs. */
export function runFit(sessions: Session[], runs: ActivitySummary[], plan: { date: string; kind: string; title: string }[], today: string): RunFit {
  const legs = sessions.filter((s) => /lower|full/i.test(s.title));
  const timing: RunFit["timing"] = [];
  const key = (k: string) => ["long", "tempo", "intervals", "race"].includes(k);
  for (const s of legs.filter((x) => x.date >= addDays(today, -14))) {
    const next = plan.find((p) => p.date === addDays(s.date, 1) && key(p.kind));
    if (next) timing.push({ tone: "watch", text: `${s.title} on ${short(s.date)} was the day before ${next.title}. Heavy legs need 48 h before a key run.` });
  }
  const upcoming = plan.filter((p) => p.date >= today && key(p.kind)).slice(0, 2);
  if (!timing.length) timing.push({ tone: "good", text: "Leg days have been kept away from your long runs and quality sessions. Keep it that way." });
  if (upcoming.length) timing.push({ tone: "good", text: `Next key runs: ${upcoming.map((p) => `${p.title} (${short(p.date)})`).join(", ")}. The planner keeps legs off the day before.` });
  const easy = runs.filter((r) => /easy|recovery/i.test(r.name ?? "") && r.avg_hr);
  const after = easy.filter((r) => legs.some((s) => s.date === addDays(day(r), -1)));
  const other = easy.filter((r) => !after.includes(r));
  const avg = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
  const effect = after.length >= 2 && other.length >= 2
    ? (() => {
      const d = Math.round(avg(after.map((r) => r.avg_hr!)) - avg(other.map((r) => r.avg_hr!)));
      return d >= 4 ? `Easy runs the day after legs average ${d} bpm higher than other easy runs. Keep those runs extra easy, or move leg day earlier.`
        : `Easy runs the day after legs are within ${Math.max(0, d)} bpm of your other easy runs: the gym isn't costing your running.`;
    })() : null;
  return { timing, effect };
}

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function buildStrengthCoach(today: string, acts: ActivitySummary[], runs: ActivitySummary[], plan: { date: string; kind: string; title: string }[]): StrengthCoach {
  const sessions = acts.filter((a) => (a.type ?? "").includes("strength")).map(parseSession).filter((s): s is Session => s !== null).sort((a, b) => a.date.localeCompare(b.date));
  const lastS = sessions[sessions.length - 1];
  return {
    last: lastS ? reviewSession(lastS, sessions.slice(0, -1)) : null,
    lifts: liftTrends(sessions, today),
    coverage: coverage(sessions, today),
    fit: runFit(sessions, runs, plan, today),
  };
}

import { and, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { activities } from "./garmin";
import { londonDate } from "./dates";

export async function getStrengthCoach(today = londonDate()): Promise<StrengthCoach> {
  const [gym, runs, plan] = await Promise.all([
    activities(addDays(today, -84), today, "strength", 200).catch(() => [] as ActivitySummary[]),
    activities(addDays(today, -42), today, "running", 200).catch(() => [] as ActivitySummary[]),
    db().select({ date: schema.runnaSessions.date, kind: schema.runnaSessions.kind, title: schema.runnaSessions.title }).from(schema.runnaSessions)
      .where(and(gte(schema.runnaSessions.date, addDays(today, -14)), lte(schema.runnaSessions.date, addDays(today, 14)))),
  ]);
  return buildStrengthCoach(today, gym, runs, plan);
}
