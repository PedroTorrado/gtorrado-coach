/**
 * GT's own strength plan (the "2027 London Strength Plan" calendar): three distinct sessions.
 * The live descriptions come from the synced calendar; these Week 6 copies are the fallback.
 * Builds 1x, 2x and 3x-a-week sessions from them, and pairs each exercise with GT's last Hevy sets.
 */
import type { ActivitySummary } from "./garmin";
import type { Exercise } from "./strength-plan";

export type PlanType = "lower" | "upper" | "full";
export type PlanItem = { name: string; target: string; note: string | null; raw: string };
export type PlanSession = { type: PlanType; week: number | null; items: PlanItem[] };

export const DEFAULT_PLAN: Record<PlanType, string> = {
  lower: `LOWER - Week 6

1. Warm-up 5': banded lateral walks + clamshells + leg swings
2. Plyos: Single-leg pogo 3x10/leg + Bounding 3x20 m
3. Back squat 3x5 @ 82.5 (full 2-3' rest)
4. DB step-ups (knee-height box) 3x8/leg @ 32
5. Seated calf raise 3x10 (start 50 kg)
6. Copenhagen plank 3x20s/side`,
  upper: `UPPER + CORE - Week 6

1. Incline DB press 3x6-8 @ 52-56 total (straight sets, ~2' rest)
2. Lat pulldown 3x8
3. DB shoulder press 3x8-10 @ 36-40 total (lighter, after incline)
4. Preacher curl (barbell) 2x8
5. Triceps rope pushdown 2x12
6. Rear delt reverse fly (machine) 2x10-12
7. Abs superset x3: Hanging leg raise 8-12  /  Ab crunch machine 10-12 (add load weekly)`,
  full: `FULL BODY - Week 6

1. Warm-up: Hip abduction machine 1x15
2. Hip thrust (machine) 4x8 @ 100
3. Single-leg lying leg curl 3x8/leg (start ~25 kg/leg; +2.5-5 kg when easy)
4. Superset x3: Bench press 1x4-5 @ 85 + 2x6 @ 80  /  One-arm DB row 8/arm (start 30 kg DB)
5. Superset x3: Pull-ups (stop 1 short of failure)  /  Back extension 12 (add plate when easy)`,
};

export const typeOfTitle = (t: string): PlanType | null => (/full/i.test(t) ? "full" : /lower/i.test(t) ? "lower" : /upper/i.test(t) ? "upper" : null);

const leadName = (p: string) => p.replace(/\s+(\d+(x|\s|-|\/|$)|to\b|stop\b).*$/i, "").trim();

export function parsePlanItem(line: string): PlanItem {
  const raw = line.replace(/^\d+\.\s*/, "").trim();
  const notes = [...raw.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  let text = raw.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const head = text.match(/^([^:]*?(superset|plyos|warm-up)[^:]*):\s*(.*)$/i);
  if (head) {
    const label = head[1], body = head[3];
    if (/superset/i.test(label)) {
      const rounds = label.match(/x(\d+)/)?.[1];
      const parts = body.split(/\s*\/\s*(?=[A-Z])/);
      const names = parts.map(leadName);
      const rx = parts.map((p, i) => p.slice(names[i].length).trim() || "to 1 short of failure");
      return { name: `${/abs/i.test(label) ? "Abs: " : "Superset: "}${names.join(" + ")}`, target: `${rounds ? `${rounds} rounds: ` : ""}${rx.join(" / ")}`, note: notes.join("; ") || null, raw };
    }
    if (/plyos/i.test(label)) return { name: `Plyos: ${body.split(/\s*\+\s*/).map(leadName).join(" + ")}`, target: body, note: notes.join("; ") || null, raw };
    const mins = label.match(/(\d+)'/)?.[1];
    return { name: `Warm-up${mins ? ` (${mins} min)` : ""}`, target: body, note: null, raw };
  }
  const m = text.match(/^(.*?)\s+(\d+x\S.*)$/);
  if (m) return { name: m[1], target: m[2], note: notes.join("; ") || null, raw };
  return { name: text, target: "", note: notes.join("; ") || null, raw };
}

export function parsePlanSession(description: string, title = ""): PlanSession | null {
  const type = typeOfTitle(title) ?? typeOfTitle(description.split("\n")[0] ?? "");
  if (!type) return null;
  const week = Number(description.match(/Week (\d+)/i)?.[1]) || null;
  const items = description.split("\n").filter((l) => /^\s*\d+\.\s/.test(l)).map(parsePlanItem);
  return items.length ? { type, week, items } : null;
}

export const defaultSession = (t: PlanType) => parsePlanSession(DEFAULT_PLAN[t])!;

// Plan wording → Hevy exercise names
const HEVY: [RegExp, RegExp][] = [
  [/back squat/i, /^squat \(barbell\)/i], [/step-?up/i, /step up/i], [/calf/i, /calf/i], [/copenhagen/i, /copenhagen/i],
  [/pogo/i, /pogo/i], [/box jump/i, /box jump/i], [/incline db press/i, /incline.*(dumbbell|db)/i], [/pulldown/i, /pulldown/i],
  [/shoulder press/i, /shoulder press/i], [/curl \(barbell\)|preacher/i, /preacher|bicep curl/i], [/pushdown/i, /pushdown/i],
  [/rear delt/i, /rear delt/i], [/hanging leg raise/i, /hanging (knee|leg) raise/i], [/crunch/i, /crunch/i], [/hip thrust/i, /hip thrust/i],
  [/leg curl/i, /leg curl/i], [/bench press/i, /^bench press/i], [/db row|one-arm/i, /row/i], [/pull-?ups?/i, /pull ?up/i],
  [/back extension/i, /back extension/i], [/hip abduction/i, /abduction/i],
];

/** The Hevy name pattern for a plan exercise (or one part of a superset), or null. */
export const hevyPattern = (planText: string): RegExp | null => HEVY.find(([plan]) => plan.test(planText))?.[1] ?? null;

type Logged = { name: string; sets: string };
export function lastSets(item: PlanItem, history: { name: string; sets: string }[][]): string | null {
  const found: string[] = [];
  for (const [plan, hevy] of HEVY) {
    if (!plan.test(item.raw)) continue;
    for (const session of history) {
      const hit = session.find((e) => hevy.test(e.name));
      if (hit) { found.push(`${hit.name.replace(/\s*\(.*\)$/, "")} ${hit.sets}`); break; }
    }
  }
  return found.length ? found.join(" · ") : null;
}

const MAIN = /squat|hip thrust|step-?up|bench|incline|pulldown|row|pull-?up/i;
const RUNNER = /plyos|pogo|calf|copenhagen|leg curl|back extension|shoulder press/i;
const priority = (i: PlanItem): 1 | 2 | 3 => (/warm-up/i.test(i.name) ? 1 : MAIN.test(i.name) ? 1 : RUNNER.test(i.name) ? 2 : 3);

export function toExercise(i: PlanItem, history: Logged[][]): Exercise {
  const plyo = /plyos|pogo|jump|bound/i.test(i.name);
  const lightTarget = /warm-up/i.test(i.name) ? i.target : plyo ? "Skip today"
    : /superset|abs:/i.test(i.name) ? "2 rounds, 2-3 reps in reserve"
      : /@/.test(i.target) ? `2 sets ${i.target.replace(/^\d+x/, "x")}, or last week's load, 2-3 reps in reserve`.replace(/\s+/g, " ")
        : "2 easy sets";
  return { name: i.name, target: i.target, lightTarget, note: i.note ?? undefined, last: lastSets(i, history), priority: priority(i), plyo };
}

export type Templates = Record<PlanType, PlanSession>;
const pick = (s: PlanSession, re: RegExp) => s.items.filter((i) => re.test(i.raw));

/** Session contents for each kind. 3x = the plan as written; 2x and 1x are rebuilt from it. */
export function sessionItems(kind: "lower" | "upper" | "full" | "a" | "b" | "one", t: Templates): PlanItem[] {
  switch (kind) {
    case "lower": case "upper": case "full": return t[kind].items;
    // 2x: A keeps the quad and plyo work plus the main push and pull; B the hips, hamstrings, chest/back supersets and core.
    case "a": return [...pick(t.lower, /warm-up|plyos|squat|step-?up|calf|copenhagen/i), ...pick(t.upper, /incline|pulldown/i)];
    case "b": return [...pick(t.full, /warm-up|hip thrust|leg curl|superset/i), ...pick(t.upper, /abs superset|shoulder press/i)];
    // 1x: only what protects a runner most: plyos, squat, hip thrust, calves, Copenhagen, one push + pull superset.
    case "one": return [...pick(t.lower, /warm-up|plyos|squat|calf|copenhagen/i), ...pick(t.full, /hip thrust|bench press/i)];
  }
}

export const SPLIT_WHY: Record<"a" | "b" | "one", string> = {
  a: "2 gym days: Strength A takes the plan's Lower (plyos, squat, step-ups, calves, Copenhagen) plus the two main upper lifts.",
  b: "2 gym days: Strength B takes the plan's Full Body (hip thrust, leg curl, bench/row and pull-up supersets) plus core and shoulder press. Arm isolation work is dropped to save time.",
  one: "1 gym day: only what protects a runner most: plyos, squat, hip thrust, calves and Copenhagen, plus one push/pull superset.",
};
