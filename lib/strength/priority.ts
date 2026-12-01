/**
 * C4: which exercise goes first when time is short. Each row gets a score from three things:
 *  - its role in the plan (the strength doc's "never cut" list, then main lifts, runner work, accessories, arms last);
 *  - what the muscles it trains have done in the last 7 days (under target scores up, over target scores down);
 *  - GT's standing goals (core, and hip/glute stability).
 * Pure, so the sheet and the tests share it.
 */
import { MUSCLES, musclesOf, type Muscle, type MuscleStatus } from "../muscles";
import type { Exercise } from "../strength-plan";

/** The strength doc: "Do not cut: squat, plyos, step-ups, hip thrust, leg curl, Copenhagen plank, ankle primer." */
export const NEVER_CUT = /warm|ankle primer|back squat|^squat|plyos|pogo|bound|step-?ups?|hip thrust|leg curl|copenhagen/i;
const MAIN = /squat|bench|incline|pulldown|row|pull-?ups?|press/i;
const RUNNER = /calf|tibialis|back extension|abduction/i;
const ARMS = /preacher|bicep|\bcurl\b(?!.*leg)|pushdown|triceps|skull|dip/i;
/** Core work that can live in the rests of a main lift, at the same station. */
export const CORE = /^abs:|hanging (leg|knee) raise|dead ?bug|side plank|crunch|leg raise/i;
/** Lifts with long rests where core fits in between sets. */
const HOST = /hip thrust|back squat|^squat|bench press|superset: bench/i;
const GOALS: Muscle[] = ["core", "hips", "glutes"];

export type Scored = { e: Exercise; score: number; low: Muscle[]; high: Muscle[]; protected: boolean };

const label = (m: Muscle) => MUSCLES.find((x) => x.key === m)!.label.toLowerCase().replace("achilles", "Achilles");

export function scoreOf(e: Exercise, status: MuscleStatus[] = []): Scored {
  const by = new Map(status.map((s) => [s.key, s]));
  const hit = Object.entries(musclesOf(e.name)).filter(([, w]) => w >= 1).map(([m]) => m as Muscle);
  const low = hit.filter((m) => by.get(m)?.state === "low");
  const high = hit.filter((m) => by.get(m)?.state === "high");
  // A row done in the rests of a main lift costs about a minute, so it stays.
  const isProtected = NEVER_CUT.test(e.name) || Boolean(e.inRests);
  const role = isProtected ? 100 : ARMS.test(e.name) && !MAIN.test(e.name) ? 10 : MAIN.test(e.name) ? 70 : RUNNER.test(e.name) || CORE.test(e.name) ? 50 : 30;
  const score = role + low.length * 15 - high.length * 15 + (hit.some((m) => GOALS.includes(m)) ? 10 : 0);
  return { e, score, low, high, protected: isProtected };
}

/**
 * The order to drop rows in, first to go first. Protected rows never appear. A row for a muscle the session called
 * under target only comes after every row that trains an over-target muscle.
 */
export function dropOrder(ex: Exercise[], status: MuscleStatus[] = []): Scored[] {
  const tier = (s: Scored) => (s.low.length ? 2 : s.high.length ? 0 : 1);
  return ex.map((e) => scoreOf(e, status)).filter((s) => !s.protected)
    .sort((a, b) => tier(a) - tier(b) || a.score - b.score || ex.indexOf(b.e) - ex.indexOf(a.e));
}

/** Why a row was dropped, in the same words the session intro uses. */
export function dropReason(s: Scored, status: MuscleStatus[] = []): string {
  const name = s.e.name.replace(/^(superset|abs):\s*/i, "");
  const m = s.high[0] && status.find((x) => x.key === s.high[0]);
  if (m) return `${name} (${label(m.key)} already ${m.sets} sets this week, above ${m.target[1]})`;
  if (ARMS.test(s.e.name)) return `${name} (arms go first)`;
  return name;
}

/**
 * Before dropping anything, move core work into the rests of a main lift at one station
 * (e.g. hanging leg raises between hip-thrust sets). Returns the new rows and the host's name, or null.
 */
export function coreIntoRests(ex: Exercise[]): { exercises: Exercise[]; host: string; core: string } | null {
  const core = ex.find((e) => CORE.test(e.name) && !e.inRests);
  const host = ex.find((e) => HOST.test(e.name));
  if (!core || !host) return null;
  const coreName = core.name.replace(/^abs:\s*/i, "");
  const hostName = host.name.replace(/^superset:\s*/i, "").split(" + ")[0];
  return {
    exercises: ex.map((e) => (e === core ? { ...e, inRests: hostName, note: `In the rests of ${hostName.toLowerCase()}, at the same station` } : e)),
    host: hostName, core: coreName,
  };
}

/** When a row for a short muscle had to go: say so, so the trim agrees with "they get your best effort today". */
export function shortNote(rows: Scored[]): string {
  const muscles = [...new Set(rows.flatMap((r) => r.low))].map(label);
  const list = muscles.length > 1 ? `${muscles.slice(0, -1).join(", ")} and ${muscles[muscles.length - 1]}` : muscles[0];
  const names = rows.map((r) => r.e.name.replace(/^(superset|abs):\s*/i, ""));
  return `${list.charAt(0).toUpperCase() + list.slice(1)} ${muscles.length > 1 ? "are" : "is"} short this week, but there isn't time for ${names.join(" or ")} today: do ${names.length > 1 ? "them" : "it"} first next session.`;
}
