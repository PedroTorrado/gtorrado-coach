/**
 * A done strength session, opened from the Strength tab: what was lifted (from Hevy, or the watch's own count
 * until Hevy syncs), a coach review, a short check-in (how hard, how it felt, any pain, finished or not) and
 * GT's own notes. Pure and rule-based, so it runs on the phone as GT answers; the AI coach can take the same
 * inputs once the API key is on.
 */
import type { ActivitySummary } from "./garmin";
import { parseSession, reviewSession, WEAK_LINKS, type ExerciseChange, type Session } from "./strength-coach";

export type Feel = "strong" | "ok" | "heavy";
export type Pain = "none" | "little" | "yes";
export type Finished = "all" | "most" | "short";
export type CheckIn = { rpe: number | null; feel: Feel | null; pain: Pain | null; painWhere: string; finished: Finished | null; notes: string;
  /** H1: the Hevy workout this check-in is about (set when the Hevy API is on). */
  hevyId?: string | null };
export const EMPTY_CHECKIN: CheckIn = { rpe: null, feel: null, pain: null, painWhere: "", finished: null, notes: "" };

export type LoggedExercise = { name: string; sets: string[]; change: ExerciseChange | null };
export type LoggedSession = {
  date: string; id: number; title: string; source: "hevy" | "watch";
  minutes: number | null; avgHr: number | null; maxHr: number | null; load: number | null;
  setCount: number; repCount: number; zoneMin: number[];
  exercises: LoggedExercise[];
  /** The Hevy review against last time (null for a watch-only session). */
  base: { headline: string; wins: string[]; work: string[] } | null;
  weakLinks: string[]; // weak links this session trained
  missingThisWeek: string[]; // weak links nothing trained in the 7 days to this session
  nextRun: { date: string; title: string; kind: string } | null;
  legs: boolean;
};
export type Review = { headline: string; went: string[]; work: string[]; next: string[]; reply: string | null };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const day = (a: ActivitySummary) => (a.start_local ?? "").slice(0, 10);
const LEGS = /squat|lunge|step.?up|deadlift|rdl|romanian|leg (press|curl|extension)|calf|thrust|bridge|hop|jump|bound|copenhagen|abduction|adductor|clamshell|band walk/i;

/** "TRICEPS_EXTENSION/BENCH_DIP" → "Bench dip". */
export function watchName(raw: string | undefined): string {
  if (!raw || /^unknown$/i.test(raw)) return "Not recognised by the watch";
  const s = raw.split("/").pop()!.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type WatchSet = { exercise?: string; reps?: number; weight_kg?: number; duration_s?: number };

/** The watch's own sets, grouped by exercise in the order first done (supersets stay together). */
export function watchExercises(sets: WatchSet[]): LoggedExercise[] {
  const out: LoggedExercise[] = [];
  for (const s of sets) {
    const name = watchName(s.exercise);
    let e = out.find((x) => x.name === name);
    if (!e) out.push((e = { name, sets: [], change: null }));
    e.sets.push(s.weight_kg ? `${s.weight_kg} kg × ${s.reps ?? 0}` : s.reps ? `${s.reps}` : s.duration_s ? `${s.duration_s}s` : "1 set");
  }
  return out;
}

const hevySets = (raw: string) => raw.split(",").map((x) => x.trim().replace(/^(\d+(?:\.\d+)?)×(\d+)$/, "$1 kg × $2")).filter(Boolean);

/** Build the session view. `history` is every strength activity in the last few months (for "last time"). */
export function buildLogged(a: ActivitySummary, history: ActivitySummary[], watchSets: WatchSet[] | null, runs: { date: string; kind: string; title: string }[]): LoggedSession {
  const date = day(a);
  const parsed = parseSession(a);
  const sessions = history.map(parseSession).filter((s): s is Session => s !== null).sort((x, y) => x.date.localeCompare(y.date));
  let exercises: LoggedExercise[], base: LoggedSession["base"] = null;
  if (parsed) {
    const r = reviewSession(parsed, sessions.filter((s) => s.date < date));
    exercises = parsed.exercises.map((e) => ({ name: e.name, sets: hevySets(e.raw), change: r.changes.find((c) => c.name === e.name) ?? null }));
    base = { headline: r.headline, wins: r.wins, work: r.work };
  } else exercises = watchExercises(watchSets ?? []);
  const names = exercises.map((e) => e.name);
  const z = (a.hr_zones ?? {}) as Record<string, number>;
  const weekFrom = new Date(Date.parse(`${date}T12:00:00Z`) - 6 * 864e5).toISOString().slice(0, 10);
  const week = [...sessions.filter((s) => s.date >= weekFrom && s.date < date).flatMap((s) => s.exercises.map((e) => e.name)), ...names];
  const nextRun = runs.filter((r) => r.date > date && r.kind !== "strength" && r.kind !== "stretch").sort((x, y) => x.date.localeCompare(y.date))[0] ?? null;
  return {
    date, id: a.id, title: a.name ?? "Strength", source: parsed ? "hevy" : "watch",
    minutes: num(a.duration_min) !== null ? Math.round(a.duration_min!) : null, avgHr: num(a.avg_hr), maxHr: num(a.max_hr), load: num(a.training_load),
    setCount: num(a.sets) ?? exercises.reduce((t, e) => t + e.sets.length, 0), repCount: num(a.reps) ?? 0,
    zoneMin: [z.z1_min ?? 0, z.z2_min ?? 0, z.z3_min ?? 0, z.z4_min ?? 0, z.z5_min ?? 0],
    exercises, base,
    weakLinks: WEAK_LINKS.filter((w) => names.some((n) => w.match.test(n))).map((w) => w.label),
    missingThisWeek: WEAK_LINKS.filter((w) => !week.some((n) => w.match.test(n))).map((w) => w.label),
    // A leg day means real leg volume, not one set of squats in an upper session.
    nextRun, legs: exercises.filter((e) => LEGS.test(e.name)).reduce((t, e) => t + e.sets.length, 0) >= 5,
  };
}

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
const KEY_RUN = ["long", "tempo", "intervals", "race", "threshold", "hills", "fartlek"];

/** Which check-in questions are still open. */
export function openQuestions(c: CheckIn): (keyof CheckIn)[] {
  return (["rpe", "feel", "pain", "finished"] as const).filter((k) => c[k] === null);
}

/** The coach's review: the lifts, the effort, the weak links, the next run, and what GT told it. */
export function reviewLogged(s: LoggedSession, c: CheckIn): Review {
  const went: string[] = [], work: string[] = [], next: string[] = [];
  let headline = s.base?.headline
    ?? (s.exercises.length
      ? `Your watch counted ${s.setCount} sets and ${s.repCount} reps in ${s.minutes ?? "?"} min. The weights arrive when Hevy syncs; then I'll compare each lift with last time.`
      : "Logged on your watch. The exercises arrive when Hevy syncs.");

  if (s.base) { went.push(...s.base.wins); work.push(...s.base.work); }
  if (s.weakLinks.length) went.push(`Runner's weak links trained: ${s.weakLinks.join(", ").toLowerCase()}.`);
  if (s.missingThisWeek.length && s.missingThisWeek.length < 6) work.push(`Nothing for ${s.missingThisWeek.join(", ").toLowerCase()} in the last 7 days. Even 2 sets next session covers it.`);
  if (!s.legs && s.exercises.length >= 4) went.push("An upper-body day: it leaves your legs fresh for running.");

  const hard = s.zoneMin[2] + s.zoneMin[3] + s.zoneMin[4];
  if (s.avgHr && s.minutes) {
    if (hard >= 5) work.push(`${Math.round(hard)} min in zone 3 or above: short rests or circuits. Fine now and then, but strength work wants full rests (2-3 min on the big lifts).`);
    else if (s.minutes >= 30) went.push(`Heart rate stayed low (average ${s.avgHr} bpm): proper rests between sets, which is how strength is built.`);
  }

  // What GT said.
  if (c.rpe !== null) {
    if (c.rpe >= 9) { work.push(`You rated it ${c.rpe}/10: close to the limit. In marathon training, aim for 7-8, two reps left in the tank.`); next.push("Keep the same weights next time and own the reps before adding load."); }
    else if (c.rpe <= 5) next.push(`Only ${c.rpe}/10: add 2.5-5 kg to the main lifts next time.`);
    else went.push(`${c.rpe}/10 is the right effort: hard but repeatable.`);
  }
  if (c.feel === "strong" && (c.rpe ?? 7) <= 8) next.push("You felt strong: go up a step on one or two lifts next time.");
  if (c.feel === "heavy") next.push("Felt heavy: check sleep and food around gym days. One heavy day is noise; two in a row is a sign to back off.");
  if (c.pain === "yes" || c.pain === "little") {
    const where = c.painWhere.trim() ? ` (${c.painWhere.trim()})` : "";
    const legs = /knee|calf|achilles|shin|ham|hip|foot|ankle|quad|glute|groin|back/i.test(c.painWhere);
    work.unshift(c.pain === "yes"
      ? `You flagged pain${where}. Skip anything that provokes it next session${legs ? ", and keep the next run easy" : ""}. If it's still there in 3 days, see a physio.`
      : `A small niggle${where}: keep an eye on it. If it changes how you move or gets worse, stop that exercise.`);
  }
  if (c.finished === "short") next.push("Cut short is fine. Don't double up next time: just do the next session as planned.");
  if (c.finished === "most") went.push("Most of the plan done: that's what counts.");

  if (s.nextRun) {
    const key = KEY_RUN.includes(s.nextRun.kind);
    next.push(s.legs && key
      ? `${short(s.nextRun.date)}: ${s.nextRun.title}. Legs worked today, so eat well tonight and warm up longer.`
      : `${short(s.nextRun.date)}: ${s.nextRun.title}.${!s.legs ? " Your legs are fresh for it." : ""}`);
  }

  if (c.pain === "yes") headline = `${headline} Pain comes first though: see below.`;
  const note = c.notes.trim();
  const reply = note ? noteReply(note) : null;
  return { headline, went: went.slice(0, 5), work: work.slice(0, 4), next: next.slice(0, 4), reply };
}

const NOTE_RULES: [RegExp, string][] = [
  [/\b(pain|injur|hurt|sore|knee|calf|achilles|shin|hamstring|foot|hip|ankle|back|shoulder|elbow|wrist|niggle|tweak)/i,
    "Thanks for flagging it. Skip anything that provokes it next session, and if it changes how you run or is still there in 3 days, see a physio. Set the pain question above so I carry it into your next workout."],
  [/\b(sick|ill|cold|flu|fever|covid|virus|stomach)/i, "Noted. While you're unwell, light sessions only, or rest. Lost a week? Strength comes back fast."],
  [/\b(slept|sleep|tired|fatigue|exhausted|stress|stressed|busy day|work\b)/i, "Noted: a tired day isn't a weaker you. If loads felt heavy, keep them the same next time rather than adding."],
  [/\b(hotel|travel|trip|holiday|away|airport)/i, "Noted, a travel session. Anything you got done away counts; next time back in your gym, pick up the loads from your last Hevy session."],
  [/\b(busy|queue|no (rack|bench|machine)|swap|swapped|replaced|instead|equipment)/i, "Got it: swaps are fine when they hit the same muscles. Log the swap in Hevy so I compare like with like."],
  [/\b(hevy|forgot|didn'?t log|not logged|log)/i, "No problem. Your watch's count is shown above; if you add it in Hevy later, the full sets replace it here."],
  [/\b(short|cut|ran out|late|quick)/i, "A short session beats none. Don't add the missed sets to the next one."],
  [/\b(good|great|strong|easy|pb|pr|personal best|record)/i, "Good to hear. When a lift feels that good two sessions running, add a step (2.5-5 kg)."],
];

/** The coach's answer to GT's note on a strength session. Rule-based until the AI coach is on. */
export function noteReply(note: string): string {
  return NOTE_RULES.find(([re]) => re.test(note))?.[1] ?? "Thanks, saved with this session. I'll read it before your next one.";
}

/** One line for the next workout from the last check-in, so what GT said carries forward. */
export function carryForward(date: string, c: CheckIn | null): string | null {
  if (!c) return null;
  const when = short(date);
  if (c.pain === "yes") return `You flagged pain${c.painWhere.trim() ? ` (${c.painWhere.trim()})` : ""} on ${when}: skip anything that provokes it.`;
  if (c.rpe !== null && c.rpe >= 9) return `${when}'s session was ${c.rpe}/10: hold the weights this time.`;
  if (c.feel === "strong" && (c.rpe ?? 7) <= 7) return `You felt strong on ${when}: try a step up on the main lifts.`;
  return null;
}

export function parseCheckIn(raw: string | null): CheckIn | null {
  if (!raw) return null;
  try { return { ...EMPTY_CHECKIN, ...JSON.parse(raw) }; } catch { return null; }
}
