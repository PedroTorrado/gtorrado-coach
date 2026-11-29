/**
 * How a strength coach for a marathoner plans: by muscle group, not by session name. Each exercise is mapped to the
 * muscles it trains (a primary mover counts as a full set, a helper as half), so the app can see what was trained,
 * how much and how recently, and plan the next session from that history. Pure, so it runs anywhere.
 */
export type Muscle = "quads" | "glutes" | "hamstrings" | "calves" | "hips" | "core" | "chest" | "back" | "shoulders" | "arms";

export const MUSCLES: { key: Muscle; label: string; legs: boolean; why: string }[] = [
  { key: "quads", label: "Quads", legs: true, why: "They take the landing at every stride. Strong quads hold your form in the last 10 km, when the marathon is decided." },
  { key: "glutes", label: "Glutes", legs: true, why: "Your main push-off muscle, and they keep the pelvis level. Weak glutes show up as knee and IT band trouble." },
  { key: "hamstrings", label: "Hamstrings", legs: true, why: "They pull the leg through and brake it before landing. The muscle runners strain most often, so they get their own work." },
  { key: "calves", label: "Calves and Achilles", legs: true, why: "They take 2-3 times your body weight on every step. Heavy calf raises and hops keep the Achilles springy and healthy." },
  { key: "hips", label: "Hip stabilisers", legs: true, why: "Adductors and abductors keep the knee tracking straight. Copenhagen planks and band work protect the groin and knees." },
  { key: "core", label: "Core", legs: false, why: "It stops energy leaking when you're tired, so your stride stays tall instead of collapsing late in the race." },
  { key: "chest", label: "Chest", legs: false, why: "Upper-body pushing keeps the muscle you want to keep while running burns a lot of energy." },
  { key: "back", label: "Back", legs: false, why: "Pulling work keeps your posture upright and balances all the pushing. It also drives the arm swing." },
  { key: "shoulders", label: "Shoulders", legs: false, why: "A steady arm swing sets your rhythm. Healthy shoulders also make pressing safer." },
  { key: "arms", label: "Arms", legs: false, why: "Small muscles: a few sets a week keep them, and they help the bigger lifts." },
];

type Hit = Partial<Record<Muscle, number>>;
// First match wins, so the specific patterns come first (leg curl before curl, bench dip before bench press).
const RULES: [RegExp, Hit][] = [
  [/leg curl|hamstring curl|nordic/i, { hamstrings: 1 }],
  [/leg extension/i, { quads: 1 }],
  [/hip thrust|glute bridge|glute kickback/i, { glutes: 1, hamstrings: 0.5 }],
  [/back extension|hyperextension|good morning/i, { glutes: 0.5, hamstrings: 0.5, core: 0.5 }],
  [/step.?up|lunge|split squat|single.?leg squat|pistol/i, { quads: 1, glutes: 1 }],
  [/squat|leg press|hack/i, { quads: 1, glutes: 0.5 }],
  [/calf|pogo|hop|bound|skip|box jump|jump/i, { calves: 1 }],
  [/copenhagen|adduct/i, { hips: 1, core: 0.5 }],
  [/abduct|clamshell|band walk|lateral walk|monster walk/i, { hips: 1 }],
  [/plank|dead ?bug|crunch|knee raise|leg raise|pallof|sit.?up|bird ?dog|ab wheel|rollout|hollow/i, { core: 1 }],
  [/dip|triceps|pushdown|skull/i, { arms: 1 }],
  [/bicep|preacher|hammer curl|\bcurl/i, { arms: 1 }],
  [/incline/i, { chest: 1, shoulders: 0.5, arms: 0.5 }],
  [/bench|push.?up|chest press|fly|flye/i, { chest: 1, arms: 0.5 }],
  [/rear delt|face pull|reverse fly/i, { shoulders: 1, back: 0.5 }],
  [/shoulder press|overhead|military|lateral raise|arnold/i, { shoulders: 1, arms: 0.5 }],
  [/row|pulldown|pull.?up|chin.?up|lat /i, { back: 1, arms: 0.5 }],
];

/** The muscles one exercise trains. Supersets ("Bench press + One-arm DB row") count each part. */
export function musclesOf(name: string): Hit {
  const out: Hit = {};
  for (const part of name.replace(/^(superset|abs|plyos):\s*/i, "").split(/\s*\+\s*/)) {
    const hit = RULES.find(([re]) => re.test(part))?.[1];
    if (hit) for (const [m, w] of Object.entries(hit) as [Muscle, number][]) out[m] = Math.max(out[m] ?? 0, w);
  }
  return out;
}

export type Phase = { key: "base" | "specific" | "taper" | "recovery"; name: string; until: string; untilLabel: string; week: number; weeks: number; legScale: number; focus: string; principles: { title: string; text: string }[];
  /** The whole objective runs to London: weeks since the plan started, of all of them, and which of the 3 blocks this is. */
  season: { week: number; weeks: number; block: number; blocks: number } };

const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const weeksBetween = (a: string, b: string) => Math.floor((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / (7 * 864e5));

/** The strength block GT is in, from the race calendar: base to Cascais, race-specific to 4 weeks out, then taper. */
export function phaseOf(date: string, start = "2026-10-26", cascais = "2027-02-07", london = "2027-04-25"): Phase {
  const p = blockOf(date, start, cascais, london);
  const block = { base: 1, specific: 2, taper: 3, recovery: 3 }[p.key];
  return { ...p, season: { week: Math.max(1, weeksBetween(start, date) + 1), weeks: weeksBetween(start, london) + 1, block, blocks: 3 } };
}

function blockOf(date: string, start: string, cascais: string, london: string): Omit<Phase, "season"> {
  const taperFrom = addDays(london, -27);
  const common = {
    load: { title: "Small steps, earned", text: "Add weight only when every set hits the reps with about 2 left in the tank (effort 7-8 out of 10). That's progressive overload: the body adapts to slightly more than last time, not to exhaustion." },
    spacing: { title: "Legs away from key runs", text: "Heavy legs need about 48 hours before a long run or a quality session. On a hard-run day, run in the morning and lift in the evening, so the run gets your best legs." },
  };
  if (date <= cascais) return {
    key: "base", name: "Base strength", until: cascais, untilLabel: "the Cascais Half checkpoint, 7 Feb", week: weeksBetween(start, date) + 1, weeks: weeksBetween(start, cascais) + 1, legScale: 1,
    focus: "Build real strength while the running volume grows: heavy, low-rep lifts for the legs, springy plyos, and enough upper-body work to keep muscle.",
    principles: [
      { title: "Heavy and few reps", text: "3-6 reps on the big leg lifts. Heavy lifting makes muscles and tendons stiffer, so each stride costs less energy (better running economy), without adding bulk. Studies on trained runners show 2-8% better economy after 8-12 weeks of it." },
      { title: "Spring", text: "Hops, pogos and bounds teach the calves and Achilles to store and return energy, like a spring." },
      common.load, common.spacing,
    ],
  };
  if (date < taperFrom) return {
    key: "specific", name: "Race-specific strength", until: taperFrom, untilLabel: "the London taper, 29 Mar", week: weeksBetween(addDays(cascais, 1), date) + 1, weeks: weeksBetween(addDays(cascais, 1), taperFrom) + 1, legScale: 0.7,
    focus: "Keep the strength you built while the marathon sessions get longer: same heavy weights, fewer leg sets, so the running gets your energy.",
    principles: [
      { title: "Keep the weight, cut the sets", text: "Strength holds for weeks on about a third of the volume, as long as the weight stays heavy. So legs drop to 2 sets, loads stay put." },
      common.spacing, common.load,
    ],
  };
  if (date <= london) return {
    key: "taper", name: "Taper", until: london, untilLabel: "London Marathon, 25 Apr", week: weeksBetween(taperFrom, date) + 1, weeks: 4, legScale: 0.5,
    focus: "Arrive fresh: one short session a week, nothing new, and the last heavy leg session at least 10 days before the race.",
    principles: [{ title: "Less is more", text: "Fitness won't drop in 4 weeks, but fatigue will. Short, sharp sessions keep the strength without making you sore." }, common.spacing],
  };
  return { key: "recovery", name: "Recovery", until: addDays(london, 21), untilLabel: "3 weeks after London", week: weeksBetween(london, date) + 1, weeks: 3, legScale: 0.5, focus: "Recover from the marathon, then rebuild.", principles: [] };
}

/** Hard sets a week per muscle for a marathoner in the base block. Legs scale down in later blocks. */
const TARGET: Record<Muscle, [number, number]> = {
  quads: [6, 10], glutes: [6, 10], hamstrings: [4, 8], calves: [6, 10], hips: [3, 6], core: [6, 10], chest: [6, 10], back: [8, 12], shoulders: [4, 8], arms: [4, 8],
};

export type MuscleStatus = { key: Muscle; label: string; legs: boolean; why: string; sets: number; target: [number, number]; last: string | null; lastSets: number; state: "recovering" | "low" | "ok" | "high"; note: string };
export type Logged = { date: string; exercises: { name: string; sets: number }[] };

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Per muscle: sets in the 7 days up to `date`, when it was last trained, and whether it's ready again. */
export function muscleStatus(sessions: Logged[], date: string, phase: Phase): MuscleStatus[] {
  const from = addDays(date, -6);
  return MUSCLES.map((m) => {
    let sets = 0, last: string | null = null, lastSets = 0;
    for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
      if (s.date > date) continue;
      const n = s.exercises.reduce((t, e) => t + (musclesOf(e.name)[m.key] ?? 0) * e.sets, 0);
      if (!n) continue;
      if (s.date >= from) sets += n;
      last = s.date; lastSets = n;
    }
    const scale = m.legs ? phase.legScale : 1;
    const target: [number, number] = [Math.round(TARGET[m.key][0] * scale), Math.round(TARGET[m.key][1] * scale)];
    sets = Math.round(sets * 2) / 2;
    const ago = last ? daysBetween(last, date) : null;
    const state = ago !== null && ago <= 1 && lastSets >= 3 ? "recovering" : sets < target[0] ? "low" : sets > target[1] ? "high" : "ok";
    const note = state === "recovering" ? `Trained ${ago === 0 ? "today" : "yesterday"} (${lastSets} sets): give it 48 hours.`
      : state === "low" ? (sets ? `${sets} of ${target[0]}-${target[1]} sets this week: a priority next session.` : `Not trained in 7 days${last ? ` (last ${day(last)})` : ""}: a priority next session.`)
      : state === "high" ? `${sets} sets this week, above ${target[1]}: hold back here.`
      : `${sets} sets this week: on target.`;
    return { key: m.key, label: m.label, legs: m.legs, why: m.why, sets, target, last, lastSets, state, note };
  });
}

const lc = (s: string) => s.toLowerCase().replace("achilles", "Achilles");
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);

const PAIN: [RegExp, Muscle[]][] = [
  [/knee|quad|thigh/i, ["quads"]], [/calf|calves|achilles|shin|ankle|foot/i, ["calves"]], [/hamstring|back of (the )?leg/i, ["hamstrings"]],
  [/glute|bum|butt/i, ["glutes"]], [/hip|groin|adductor/i, ["hips"]], [/back|spine/i, ["core"]], [/shoulder/i, ["shoulders"]], [/elbow|wrist|bicep|tricep/i, ["arms"]], [/chest|pec/i, ["chest"]],
];
export const painMuscles = (where: string): Muscle[] => PAIN.filter(([re]) => re.test(where)).flatMap(([, m]) => m);

/**
 * The coach's plan for one planned session, from history: which muscles are priorities, which are still recovering,
 * and what GT reported. Returns lines for the session and a note per exercise.
 */
export function planFromHistory(exercises: string[], status: MuscleStatus[], pain: { where: string; date: string } | null): { lines: string[]; notes: Record<string, string> } {
  const by = Object.fromEntries(status.map((s) => [s.key, s])) as Record<Muscle, MuscleStatus>;
  const notes: Record<string, string> = {};
  const covered = new Set<Muscle>();
  const sore = pain ? painMuscles(pain.where) : [];
  for (const name of exercises) {
    const hit = Object.entries(musclesOf(name)).filter(([, w]) => w >= 1).map(([m]) => m as Muscle);
    hit.forEach((m) => covered.add(m));
    const recovering = hit.filter((m) => by[m].state === "recovering");
    const hurt = hit.filter((m) => sore.includes(m));
    if (hurt.length) notes[name] = `You flagged pain (${pain!.where}): go light, and skip it if it hurts.`;
    else if (recovering.length) notes[name] = `${recovering.map((m) => by[m].label).join(" and ")} trained in the last 48 h: keep 3 reps in reserve today.`;
    else {
      const low = hit.filter((m) => by[m].state === "low");
      if (low.length) notes[name] = `Priority: ${low.map((m) => `${lc(by[m].label)} ${by[m].sets} of ${by[m].target[0]}+ sets`).join(", ")} in the last 7 days.`;
    }
  }
  const lines: string[] = [];
  const low = [...covered].filter((m) => by[m].state === "low").map((m) => lc(by[m].label));
  const rec = [...covered].filter((m) => by[m].state === "recovering").map((m) => lc(by[m].label));
  const missing = status.filter((s) => s.state === "low" && !covered.has(s.key) && s.legs).map((s) => lc(s.label));
  if (low.length) lines.push(`From your last 7 days: ${list(low)} ${low.length > 1 ? "are" : "is"} under target, so ${low.length > 1 ? "they get" : "it gets"} your best effort today.`);
  if (rec.length) { const t = list(rec); lines.push(`${t.charAt(0).toUpperCase() + t.slice(1)} ${rec.length > 1 ? "are" : "is"} still recovering from the last session: those lifts stay a little lighter.`); }
  if (missing.length) lines.push(`Not in this session but short this week: ${list(missing)}. Add 2 sets at the end if you have time.`);
  return { lines, notes };
}
