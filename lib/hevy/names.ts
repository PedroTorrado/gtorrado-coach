/**
 * H1: each plan exercise under its exact Hevy name. In order of trust:
 *  1. GT's own mapping (Settings → Hevy names, stored in hevy_exercise_map);
 *  2. the name GT actually logged in Hevy for it most recently (that is Hevy's exact title);
 *  3. the Hevy library title below.
 * Also says how a load is written: dumbbell pairs as the total of both, the one-arm row as one dumbbell.
 * Pure, so the sheet, the gym view and the tests share it.
 */
import { hevyPattern } from "../strength-templates";

export type LoadKind = "barbell" | "db-pair" | "db-one" | "machine" | "body" | "time";
type Known = { plan: RegExp; hevy: string; kind: LoadKind;
  /** Which logged Hevy names count as this exercise (default: the plan's Hevy pattern). Keeps a seated row from standing in for the one-arm row. */
  logged?: RegExp };

/** Hevy library titles for every plan exercise (specific patterns first). */
export const KNOWN: Known[] = [
  { plan: /warm-?up/i, hevy: "Warm Up", kind: "time" },
  { plan: /pogo/i, hevy: "Pogo Hops", kind: "body" },
  { plan: /bound/i, hevy: "Bounding", kind: "body" },
  { plan: /single.?leg (leg )?press/i, hevy: "Single Leg Press (Machine)", kind: "machine" },
  { plan: /leg press/i, hevy: "Leg Press (Machine)", kind: "machine" },
  { plan: /back squat|^squat/i, hevy: "Squat (Barbell)", kind: "barbell" },
  { plan: /backpack step-?ups?/i, hevy: "Step Up", kind: "body" },
  { plan: /step-?ups?/i, hevy: "Dumbbell Step Up", kind: "db-pair" },
  { plan: /seated calf/i, hevy: "Seated Calf Raise", kind: "machine", logged: /seated calf/i },
  { plan: /calf/i, hevy: "Standing Calf Raise", kind: "machine", logged: /standing calf|calf raise \(/i },
  { plan: /copenhagen/i, hevy: "Copenhagen Plank", kind: "time" },
  { plan: /incline (db|dumbbell)/i, hevy: "Incline Bench Press (Dumbbell)", kind: "db-pair" },
  { plan: /pulldown/i, hevy: "Lat Pulldown (Cable)", kind: "machine" },
  { plan: /shoulder press/i, hevy: "Shoulder Press (Dumbbell)", kind: "db-pair", logged: /shoulder press.*dumbbell|dumbbell.*shoulder press/i },
  { plan: /preacher/i, hevy: "Preacher Curl (Barbell)", kind: "barbell", logged: /preacher/i },
  { plan: /pushdown/i, hevy: "Triceps Rope Pushdown", kind: "machine" },
  { plan: /rear delt/i, hevy: "Rear Delt Reverse Fly (Machine)", kind: "machine" },
  { plan: /hanging (leg|knee) raise/i, hevy: "Hanging Leg Raise", kind: "body" },
  { plan: /crunch/i, hevy: "Crunch (Machine)", kind: "machine" },
  { plan: /hip thrust/i, hevy: "Hip Thrust (Machine)", kind: "machine" },
  { plan: /glute bridge/i, hevy: "Single Leg Glute Bridge", kind: "body" },
  { plan: /leg curl/i, hevy: "Lying Leg Curl (Machine)", kind: "machine" },
  { plan: /bench press/i, hevy: "Bench Press (Barbell)", kind: "barbell", logged: /^bench press( \(barbell\))?$/i },
  { plan: /one-?arm|db row|dumbbell row/i, hevy: "Dumbbell Row", kind: "db-one", logged: /dumbbell row|one.?arm.*row|row \(dumbbell\)/i },
  { plan: /pull-?ups?/i, hevy: "Pull Up", kind: "body" },
  { plan: /back extension/i, hevy: "Back Extension (Hyperextension)", kind: "body" },
  { plan: /hip abduction|abduction/i, hevy: "Hip Abduction (Machine)", kind: "machine", logged: /abduction/i },
  { plan: /dead ?bug/i, hevy: "Dead Bug", kind: "body" },
  { plan: /side plank/i, hevy: "Side Plank", kind: "time" },
  { plan: /push-?ups?/i, hevy: "Push Up", kind: "body" },
];

export const known = (part: string) => KNOWN.find((k) => k.plan.test(part)) ?? null;
export const loadKind = (part: string): LoadKind => known(part)?.kind ?? "machine";

/** A plan row's parts: "Superset: Bench press + One-arm DB row" → ["Bench press", "One-arm DB row"]. */
export function partsOf(name: string): string[] {
  const m = name.match(/^(superset|abs|plyos):\s*(.*)$/i);
  return m ? m[2].split(/\s*\+\s*/) : [name];
}

export const mapKey = (part: string) => part.trim().toLowerCase();

export type HevyName = { name: string; source: "yours" | "logged" | "library" | "plan" };

/**
 * `overrides`: GT's mapping, keyed by mapKey(plan part). `logged`: Hevy exercise titles, most recent first.
 */
export function resolveHevyName(part: string, overrides: Record<string, string> = {}, logged: string[] = []): HevyName {
  const own = overrides[mapKey(part)];
  if (own) return { name: own, source: "yours" };
  const k = known(part);
  const re = k?.logged ?? hevyPattern(part);
  const hit = re ? logged.find((l) => re.test(l) && (!k || k.hevy === l || !KNOWN.some((o) => o !== k && o.hevy === l))) : null;
  if (hit) return { name: hit, source: "logged" };
  if (k) return { name: k.hevy, source: "library" };
  return { name: part, source: "plan" };
}

/** A warm-up row that is really one exercise ("Warm-up: Hip abduction machine 1x15"): that exercise's text. */
export function warmupExercise(name: string, target: string): string | null {
  if (!/warm-?up/i.test(name)) return null;
  const k = known(target);
  return k && !/warm/i.test(k.hevy) && /\d\s*x\s*\d/i.test(target) ? target.replace(/\s+\d+\s*x.*$/i, "").trim() : null;
}

type Row = string | { name: string; target: string };

/** Every plan part in these rows mapped to its Hevy name. */
export function hevyNames(rows: Row[], overrides: Record<string, string> = {}, logged: string[] = []): Record<string, HevyName> {
  const out: Record<string, HevyName> = {};
  for (const r of rows) {
    const name = typeof r === "string" ? r : r.name;
    for (const p of partsOf(name)) out[p] = resolveHevyName(p, overrides, logged);
    const w = typeof r === "string" ? null : warmupExercise(r.name, r.target);
    if (w) out[w] = resolveHevyName(w, overrides, logged);
  }
  return out;
}
