/**
 * The substitution table (C2, S1): for each exercise in GT's plan, what it's for, which swaps keep that purpose,
 * and which only partly do (and what they miss). Written at build time from knowledge/strength-and-recovery-plan.md
 * (coach decisions of 1 Dec 2026). The engine looks a swap up here; no LLM.
 *
 * GT never does: deadlifts or any RDL, Pallof press, ab wheel, cable crunch, face pulls.
 * Allowed but still learning (1 Dec 2026): Bulgarian split squats, so they come with beginner cues.
 */

export type Sub = { name: string; match: RegExp; note?: string };
export type Partial = Sub & { misses: string; belongs?: string };
export type PlanExercise = {
  key: string;
  name: string;
  match: RegExp;
  purpose: string;
  /** Best first. */
  good: Sub[];
  partial: Partial[];
};

export const BANNED: { name: string; match: RegExp }[] = [
  { name: "deadlift", match: /dead ?lift/i },
  { name: "RDL", match: /\brdl\b|romanian/i },
  { name: "Pallof press", match: /pallof/i },
  { name: "ab wheel", match: /ab ?wheel|rollout/i },
  { name: "cable crunch", match: /cable crunch/i },
  { name: "face pull", match: /face ?pull/i },
];

const sub = (name: string, match: RegExp, note?: string): Sub => ({ name, match, note });
const part = (name: string, match: RegExp, misses: string, belongs?: string): Partial => ({ name, match, misses, belongs });

export const PLAN_EXERCISES: PlanExercise[] = [
  {
    key: "back-squat", name: "Back squat", match: /back squat|^squat( \(barbell\))?$|barbell squat/i,
    purpose: "your weekly heavy bilateral lift (3-5 reps, 80%+ of max). Heavy loading plus plyos is what improves running economy",
    good: [sub("Hack squat", /hack squat/i, "same heavy bilateral pattern, easier to set up"), sub("Heavy leg press", /^(?!.*single)(?!.*one).*leg press/i, "two legs, heavy enough if you keep it to 5-8 hard reps")],
    partial: [
      part("Single-leg leg press", /(single|one)[- ]?leg.*leg press|leg press.*(single|one)[- ]?leg|single leg press/i,
        "the heavy load that drives running economy (it's good for single-leg strength and hip control)", "an accessory on Strength B, or after the squat on Lower"),
      part("Goblet squat", /goblet/i, "the heavy load: a good pattern drill, far too light for the heavy slot"),
      part("Smith machine squat", /smith/i, "some stability work, but it still counts as heavy if you keep 3-5 reps"),
      part("Step-ups", /step.?up/i, "the heavy bilateral load; you already do these for single-leg strength"),
    ],
  },
  {
    key: "step-up", name: "DB step-ups", match: /step.?up/i,
    purpose: "single-leg strength and knee control (your right knee drifts in and the pelvis drops)",
    good: [sub("Single-leg leg press", /(single|one)[- ]?leg.*press|single leg press/i), sub("Reverse lunge (dumbbells)", /reverse lunge|lunge/i)],
    partial: [part("Leg press (two legs)", /^(?!.*single).*leg press/i, "the single-leg control that fixes the knee drift")],
  },
  {
    key: "hip-thrust", name: "Hip thrust", match: /hip thrust|glute bridge/i,
    purpose: "glute strength for hip extension and pelvic control late in the marathon",
    good: [sub("Barbell glute bridge", /glute bridge/i), sub("Single-leg hip thrust", /single.?leg.*thrust/i, "lighter, but hits the glute med harder")],
    partial: [part("Back extension", /back extension|hyperextension/i, "load on the glutes: it's more hamstrings and lower back"), part("Cable kickback", /kickback/i, "load: fine as a finisher only")],
  },
  {
    key: "leg-curl", name: "Lying leg curl", match: /leg curl/i,
    purpose: "hamstring strength, the muscle that brakes each stride",
    good: [sub("Seated leg curl", /seated leg curl/i), sub("Single-leg lying leg curl", /single.?leg.*curl/i)],
    partial: [part("Nordic curl", /nordic/i, "nothing, but it is very hard: 2-3 slow reps, never before key runs"), part("Back extension", /back extension/i, "knee flexion: it trains the hamstrings at the hip only")],
  },
  {
    key: "calf", name: "Seated calf raise", match: /calf raise/i,
    purpose: "soleus strength: the calf muscle that takes the most load per stride and guards the Achilles",
    good: [sub("Standing calf raise", /standing calf/i, "more gastrocnemius; keep a set bent-knee"), sub("Single-leg calf raise", /single.?leg.*calf/i)],
    partial: [part("Leg press calf raise", /leg press calf|calf press/i, "nothing much: fine when the machine is taken")],
  },
  {
    key: "copenhagen", name: "Copenhagen plank", match: /copenhagen/i,
    purpose: "adductor strength, which protects the groin and steadies the pelvis",
    good: [sub("Adductor machine", /adductor|hip adduction/i, "slow, full range")],
    partial: [part("Side plank", /side plank/i, "the adductors: it's mostly obliques")],
  },
  {
    key: "plyos", name: "Plyos (pogo hops, box jumps)", match: /pogo|box jump|bound|plyo/i,
    purpose: "stiff, springy tendons: the other half of running economy",
    good: [sub("Jump rope", /rope|skipping/i, "quick ground contacts"), sub("Squat jumps", /squat jump|jump squat/i)],
    partial: [part("Calf raises", /calf raise/i, "the speed: strength without the spring")],
  },
  {
    key: "abduction", name: "Hip abduction / banded walks / clamshells", match: /abduct|band(ed)? (lateral )?walk|clamshell|monster walk/i,
    purpose: "glute med strength: the fix for the pelvic drop and right-knee drift",
    good: [sub("Hip abduction machine", /abduct/i), sub("Banded lateral walk", /band(ed)? (lateral )?walk|monster walk/i), sub("Side-lying hip raise", /side.?lying|clamshell/i)],
    partial: [],
  },
  {
    key: "bench", name: "Bench press", match: /bench press|barbell bench|^bench$/i,
    purpose: "upper-body muscle and your secondary goal, a stronger bench",
    good: [sub("Dumbbell bench press", /(db|dumbbell) (bench|press)|flat (db|dumbbell)/i), sub("Incline dumbbell press", /incline/i, "not on a shoulder-press day")],
    partial: [part("Chest press machine", /chest press/i, "the free-weight stability; fine when the bench is busy"), part("Push-ups", /push.?up/i, "load, unless weighted")],
  },
  {
    key: "row", name: "One-arm DB row / seated row", match: /row/i,
    purpose: "upper-back muscle and posture for late-race form",
    good: [sub("Seated cable row", /seated (cable )?row|cable row/i), sub("Chest-supported row", /chest.?supported|t.?bar/i), sub("One-arm DB row", /one.?arm|single.?arm|(db|dumbbell) row/i)],
    partial: [part("Lat pulldown", /pulldown/i, "the horizontal pull: it's the vertical one")],
  },
  {
    key: "pull-up", name: "Pull-ups / lat pulldown", match: /pull.?up|chin.?up|pulldown/i,
    purpose: "lats and grip, the vertical pull",
    good: [sub("Lat pulldown", /pulldown/i), sub("Assisted pull-up", /assisted/i), sub("Chin-up", /chin.?up/i)],
    partial: [part("Seated row", /row/i, "the vertical pull")],
  },
  {
    key: "back-ext", name: "Back extension", match: /back extension|hyperextension/i,
    purpose: "lower-back and glute endurance, without the deadlift you don't do",
    good: [sub("Reverse hyperextension", /reverse hyper/i), sub("Glute bridge hold", /bridge/i)],
    partial: [part("Superman", /superman/i, "load")],
  },
  {
    key: "shoulder-press", name: "DB shoulder press", match: /shoulder press|overhead press|military/i,
    purpose: "shoulder strength and upper-body muscle (not on leg days, not with incline press)",
    good: [sub("Machine shoulder press", /machine shoulder|shoulder press machine/i), sub("Arnold press", /arnold/i)],
    partial: [part("Lateral raise", /lateral raise/i, "the pressing strength; it's side delts only"), part("Incline press", /incline/i, "most of the shoulder work: and don't pair it with shoulder press")],
  },
  {
    key: "core", name: "Hanging leg raise / ab crunch machine", match: /hanging (leg|knee) raise|leg raise|ab crunch|crunch machine/i,
    purpose: "core strength for late-race form, and your visible-abs goal",
    good: [sub("Captain's chair leg raise", /captain|chair/i), sub("Ab crunch machine", /ab crunch|crunch machine/i), sub("Decline crunch", /decline crunch/i), sub("Dead bug", /dead bug/i)],
    partial: [part("Plank", /^plank|front plank/i, "the dynamic flexion: fine on a busy day")],
  },
  {
    key: "dip", name: "Chest dip", match: /dip/i,
    purpose: "chest and triceps volume",
    good: [sub("Assisted dip", /assisted dip/i), sub("Close-grip bench", /close.?grip/i)],
    partial: [part("Rope pushdown", /pushdown/i, "the chest")],
  },
  {
    key: "arms", name: "Cable curl / rope pushdown", match: /curl|pushdown|tricep/i,
    purpose: "arm volume: lowest priority, first to go when time is short",
    good: [sub("Dumbbell curl", /(db|dumbbell) curl/i), sub("Preacher curl", /preacher/i), sub("Overhead triceps extension", /overhead.*extension|skull/i)],
    partial: [],
  },
  {
    key: "rear-delt", name: "Rear-delt reverse fly", match: /rear.?delt|reverse fly/i,
    purpose: "rear shoulders and posture",
    good: [sub("Band pull-apart", /pull.?apart/i), sub("Bent-over DB reverse fly", /bent.?over.*fly/i)],
    partial: [],
  },
];

export type SwapVerdict = "good" | "partial" | "unrelated" | "banned" | "unknown";
export type SwapJudgement = {
  verdict: SwapVerdict;
  planned: PlanExercise | null;
  /** The coach's answer, 40 words or so. */
  text: string;
  /** What the plan should change, offered as an Accept / Edit / Decline card (null when nothing to change). */
  proposal: { title: string; body: string; payload: Record<string, unknown> } | null;
};

export const findPlanExercise = (name: string) => PLAN_EXERCISES.find((p) => p.match.test(name)) ?? null;

/** Exercises GT is allowed but still learning: always light, with the form cue. */
export const LEARNING: { name: string; match: RegExp; note: string }[] = [
  { name: "Bulgarian split squat", match: /bulgarian|rear.?foot elevated/i, note: "You're still learning Bulgarian split squats: bodyweight or light dumbbells, 3 reps in reserve, and stop if the front knee caves." },
];
export const learningNote = (name: string) => LEARNING.find((l) => l.match.test(name))?.note ?? null;

/** Pure: GT swapped `planned` for `done`. Was that right, and does the plan need to change? */
export function judgeSwap(planned: string, done: string): SwapJudgement {
  const j = judgeSwapCore(planned, done);
  const learn = learningNote(done);
  return learn ? { ...j, text: `${j.text} ${learn}` } : j;
}

function judgeSwapCore(planned: string, done: string): SwapJudgement {
  const p = findPlanExercise(planned);
  const banned = BANNED.find((b) => b.match.test(done));
  if (banned) {
    return { verdict: "banned", planned: p, proposal: null,
      text: `${done} is on your no list. ${p ? `For ${p.name.toLowerCase()} next time, use ${p.good[0]?.name.toLowerCase() ?? "the planned lift"}.` : "Stick to the plan's lifts."}` };
  }
  if (!p) return { verdict: "unknown", planned: null, proposal: null, text: `Saved: ${planned} → ${done}. I don't have ${planned} in your plan's table, so I've kept the note for your weekly check-in.` };
  const good = p.good.find((g) => g.match.test(done));
  if (good) {
    return { verdict: "good", planned: p, proposal: null,
      text: `Good swap. ${good.name} keeps the purpose of ${p.name.toLowerCase()}: ${p.purpose.split(".")[0]}.${good.note ? ` ${cap(good.note)}.` : ""} Log it in Hevy as done; progression carries on from it.` };
  }
  const partial = p.partial.find((x) => x.match.test(done));
  if (partial) {
    const keepNext = `${p.name} returns next session`;
    return {
      verdict: "partial", planned: p,
      text: `Fine as a one-off, but a partial swap: ${partial.name.toLowerCase()} misses ${partial.misses}. ${p.name} stays in the plan${p.good.length ? `; if you skip it again, use ${p.good.slice(0, 2).map((g) => g.name.toLowerCase().replace(/ \(.*\)$/, "")).join(", then ")}` : ""}.`,
      proposal: partial.belongs ? {
        title: `${keepNext}; ${partial.name.toLowerCase()} becomes an accessory`,
        body: `Keep ${p.name.toLowerCase()} as the heavy slot. Add ${partial.name.toLowerCase()} as ${partial.belongs}.`,
        payload: { kind: "add-accessory", exercise: partial.name, where: partial.belongs, keep: p.name, target: /leg press/i.test(partial.name) ? "3x10-12/leg" : "3x10" },
      } : null,
    };
  }
  return { verdict: "unrelated", planned: p, proposal: null,
    text: `${done} doesn't cover ${p.name.toLowerCase()} (${p.purpose.split(".")[0]}). Next time, ${p.good.length ? `swap to ${p.good[0].name.toLowerCase()}` : `keep ${p.name.toLowerCase()}`} instead.` };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Pure: a swap spotted from the log. A lift the session planned is missing, and something that substitutes for it
 * (fully or partly) was logged instead. Returns the first such pair, main lifts first.
 */
export function detectSwap(plannedNames: string[], loggedNames: string[]): { planned: string; done: string } | null {
  for (const name of plannedNames) {
    const p = findPlanExercise(name);
    if (!p || loggedNames.some((l) => p.match.test(l))) continue;
    // A logged exercise that is itself planned in this session isn't a substitute.
    const free = loggedNames.filter((l) => !plannedNames.some((pn) => findPlanExercise(pn)?.match.test(l)));
    const hit = free.find((l) => [...p.good, ...p.partial].some((s) => s.match.test(l)));
    if (hit) return { planned: p.name, done: hit };
  }
  return null;
}
