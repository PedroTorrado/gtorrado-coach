/**
 * "What should I eat now?" Rule-based, from the time of day, today's training (done and still to do),
 * the day's carb target and what's already logged. All ideas are nut-free. Written so the AI coach can
 * replace or extend it later with the same inputs.
 */
import { and, asc, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, londonDate } from "./dates";
import { TZ } from "./env";
import { activities, daySummaries, type ActivitySummary, type DaySummary } from "./garmin";
import { mealsOn, menu as loadMenu } from "./meals";
import { slotLabel, type Meal, type MealSlot, type MenuItem } from "./meals-list";
import { dayType, targets, type DayType } from "./nutrition";

export type EatNowInput = {
  nowMin: number; // minutes since midnight, London
  type: DayType; typeLabel: string;
  carbsG: [number, number]; weightKg: number;
  todo: { title: string; kind: string; durationMin: number | null }[]; // planned runs not done yet
  done: { kind: "run" | "gym" | "other"; title: string; endMin: number; durationMin: number; distanceKm: number | null }[];
  meals: Pick<Meal, "slot" | "time" | "carbsG" | "proteinG" | "title">[];
  menu?: MenuItem[];
};

export type EatNow = {
  slot: MealSlot; mode: "recovery" | "pre-run" | "meal" | "late";
  headline: string; why: string[]; ideas: string[];
  carbsG: number; proteinG: number;
  fromMenu: MenuItem[]; // GT's own usual meals that fit, best first
};

/**
 * Up to 3 of GT's usual meals for this slot, closest to the carb and protein aim first.
 * Items with no nutrition still show, after the ones that have it.
 */
export function pickFromMenu(menu: MenuItem[], slot: MealSlot, carbsG: number, proteinG: number, mode: EatNow["mode"]): MenuItem[] {
  const fits = menu.filter((m) => m.slot === slot || m.slot === null);
  const score = (m: MenuItem) => {
    if (m.carbsG == null && m.proteinG == null) return 1e6;
    let d = Math.abs((m.carbsG ?? carbsG) - carbsG) + 2 * Math.abs((m.proteinG ?? proteinG) - proteinG);
    if (mode === "pre-run" && (m.fatG ?? 0) > 15) d += 100; // keep it light before a run
    return d;
  };
  return [...fits].sort((a, b) => score(a) - score(b) || a.title.localeCompare(b.title)).slice(0, 3);
}

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const r5 = (v: number) => Math.max(0, Math.round(v / 5) * 5);
const range = ([lo, hi]: [number, number]) => (lo === hi ? `${lo}` : `${lo}-${hi}`);
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

type Level = "high" | "normal" | "low";
const level = (t: DayType): Level => (t === "rest" ? "low" : t === "easy" ? "normal" : "high");

/** Nut-free ideas. No peanut butter, granola, pesto, satay, marzipan or nut milks. */
const IDEAS: Record<MealSlot, Record<Level, string[]>> = {
  breakfast: {
    high: ["Porridge made with milk, a sliced banana and honey", "Two bagels with jam and a Greek yoghurt", "Pancakes with maple syrup, berries and a glass of milk"],
    normal: ["Porridge with milk, berries and a spoon of honey", "Scrambled eggs on two slices of sourdough", "Greek yoghurt with banana and oats"],
    low: ["Three-egg omelette with spinach and one slice of toast", "Greek yoghurt with berries and seeds (pumpkin or sunflower)", "Smoked salmon and scrambled eggs on one slice of rye"],
  },
  lunch: {
    high: ["Big rice bowl with chicken, veg and soy sauce", "Jacket potato with tuna and sweetcorn, plus a fruit", "Pasta with tomato sauce, chicken and a side of bread"],
    normal: ["Chicken or tuna wrap with salad and a fruit", "Rice bowl with salmon and veg", "Jacket potato with beans and cheese"],
    low: ["Big salad with salmon or chicken and some potatoes", "Lentil and veg soup with a slice of bread", "Chicken, quinoa and roasted veg"],
  },
  snack: {
    high: ["Banana and a Greek yoghurt", "Rice cakes with jam", "A bagel with honey", "Chocolate milk and a banana"],
    normal: ["Greek yoghurt with fruit", "Toast with honey", "Cottage cheese with fruit"],
    low: ["Greek yoghurt or skyr", "Cottage cheese with cucumber", "Two boiled eggs and an apple"],
  },
  dinner: {
    high: ["Salmon with rice and green veg", "Chicken pasta in tomato sauce with garlic bread", "Lean beef chilli with rice"],
    normal: ["Chicken, potatoes and roasted veg", "Salmon, rice and broccoli", "Turkey mince bolognese with pasta"],
    low: ["Fish or chicken with a big portion of veg and a small portion of potatoes", "Stir-fry with tofu or chicken and lots of veg", "Omelette with salad and a slice of bread"],
  },
};
const PRE_LONG_DINNER = ["White rice or pasta with chicken or white fish and a simple tomato sauce", "Gnocchi with tomato sauce and chicken, bread on the side", "Jacket potato (no skin) with tuna, plus a rice pudding"];
const PRE_RUN = ["A banana", "White toast or a bagel with jam or honey", "Rice cakes with jam", "A small bowl of porridge made with water"];
const RECOVERY_RUN = ["Chocolate milk and a bagel", "Greek yoghurt with banana and honey", "Eggs on toast with a glass of orange juice", "Rice bowl with chicken if it's a mealtime"];
const RECOVERY_GYM = ["Greek yoghurt or skyr with fruit", "Chicken wrap", "Eggs on toast", "A protein shake (nut-free brand) and a banana"];

function slotFor(nowMin: number): MealSlot | "late" {
  if (nowMin < 5 * 60) return "late";
  if (nowMin < 10 * 60 + 30) return "breakfast";
  if (nowMin < 11 * 60 + 45) return "snack";
  if (nowMin < 14 * 60 + 30) return "lunch";
  if (nowMin < 17 * 60 + 45) return "snack";
  if (nowMin < 21 * 60 + 30) return "dinner";
  return "late";
}

function core(x: EatNowInput): Omit<EatNow, "fromMenu"> {
  const lvl = level(x.type);
  const why: string[] = [];
  const logged = new Set(x.meals.map((m) => m.slot));
  const loggedCarbs = x.meals.reduce((s, m) => s + (m.carbsG ?? 0), 0);
  const loggedProtein = x.meals.reduce((s, m) => s + (m.proteinG ?? 0), 0);
  const anyCarbs = x.meals.some((m) => m.carbsG != null);

  // Which meal this is. A main meal already logged turns into a snack.
  const bySlot = slotFor(x.nowMin);
  let slot: MealSlot = bySlot === "late" ? "snack" : bySlot;
  if (slot !== "snack" && logged.has(slot)) slot = "snack";

  // Grams for this one: a quarter of the day's carbs for a main meal, half that for a snack,
  // or what's left spread over the meals still to come when GT has logged grams.
  const MAIN_ENDS = { breakfast: 10 * 60 + 30, lunch: 14 * 60 + 30, dinner: 21 * 60 + 30 } as const;
  const mainsLeft = (Object.keys(MAIN_ENDS) as (keyof typeof MAIN_ENDS)[]).filter((s) => !logged.has(s) && MAIN_ENDS[s] > x.nowMin).length;
  const share = slot === "snack" ? 0.5 : 1;
  let carbs = r5((x.carbsG[0] / 4) * share);
  if (anyCarbs) {
    const left = Math.max(0, x.carbsG[0] - loggedCarbs);
    carbs = r5(Math.min(slot === "snack" ? carbs : carbs * 1.5, (left / Math.max(1, mainsLeft + 0.5)) * share));
    why.push(`${loggedCarbs} g carbs logged so far of ${range(x.carbsG)} g today (${x.typeLabel.toLowerCase()}).`);
  } else {
    why.push(`${x.typeLabel}: ${range(x.carbsG)} g carbs today, so about ${carbs} g in this ${slot}.`);
  }
  let protein = slot === "snack" ? 20 : 35;
  if (loggedProtein >= 150) { protein = slot === "snack" ? 0 : 20; why.push(`Protein is covered already (${loggedProtein} g logged).`); }

  // 1. Just finished training and haven't eaten since: recovery first.
  const last = [...x.done].sort((a, b) => b.endMin - a.endMin)[0];
  const since = last ? x.nowMin - last.endMin : Infinity;
  const ateSince = last ? x.meals.some((m) => toMin(m.time) >= last.endMin) : false;
  if (last && since >= 0 && since <= 120 && !ateSince && last.kind !== "other") {
    const run = last.kind === "run";
    const c = run ? r5(Math.max(carbs, x.weightKg * (last.durationMin >= 75 ? 1.2 : 0.8))) : r5(Math.max(30, carbs * 0.6));
    return {
      slot, mode: "recovery",
      headline: run ? `Recovery ${slotLabel(slot).toLowerCase()}: carbs and protein in the next hour` : `Post-gym ${slotLabel(slot).toLowerCase()}: protein first`,
      why: [`${last.title} finished at ${fmt(last.endMin)}, ${since} min ago, and nothing logged since.`, run ? `About ${c} g carbs to refill, plus 30-40 g protein to repair.` : "30-40 g protein within a couple of hours helps the muscle adapt; add some carbs if a run is coming."],
      ideas: run ? RECOVERY_RUN : RECOVERY_GYM, carbsG: c, proteinG: 35,
    };
  }

  // 2. A run is still to do today.
  const next = x.todo[0];
  const hard = next && ["long", "tempo", "threshold", "intervals", "race"].includes(next.kind);
  if (next && slot === "breakfast" && !logged.has("breakfast")) {
    return {
      slot, mode: "pre-run",
      headline: hard ? `Before ${next.title}: carbs 60-90 min before` : `Before ${next.title}: keep it light`,
      why: [hard ? "A quality or long session runs on carbs: eat 1-2 g per kg, low in fat and fibre, 60-90 min before." : "An easy run is fine on a light snack or even empty for under an hour. Have proper breakfast afterwards.",
        "If you're running later in the day, have a normal breakfast instead and a light carb snack 1-2 h before the run."],
      ideas: hard ? PRE_RUN : PRE_RUN.slice(0, 2), carbsG: hard ? r5(x.weightKg * 1) : 25, proteinG: 0,
    };
  }
  if (next) why.push(`${next.title} is still to do: if it's within 2-3 h, keep this lighter, lower in fat and fibre.`);

  // 3. Late evening.
  if (bySlot === "late") {
    const dinner = logged.has("dinner");
    return {
      slot: "snack", mode: "late",
      headline: dinner ? "Late: only if you're hungry" : "Late, and no dinner logged: have a proper plate",
      why: [dinner ? "A protein snack before bed helps overnight repair without hurting sleep." : "Skipping dinner on a training day costs recovery. Keep it simple and not too heavy before bed.", ...why.slice(1)],
      ideas: dinner ? ["Greek yoghurt or skyr", "Cottage cheese", "A glass of milk"] : IDEAS.dinner.normal,
      carbsG: dinner ? 0 : carbs, proteinG: dinner ? 20 : 35,
    };
  }

  // 4. A normal meal or snack, sized for the day.
  const ideas = slot === "dinner" && x.type === "pre-long" ? PRE_LONG_DINNER : IDEAS[slot][lvl];
  if (slot === "dinner" && x.type === "pre-long") why.push("Long run tomorrow: make dinner carb-heavy and go easy on fibre and fat so the stomach is settled in the morning.");
  if (slot === "snack" && bySlot !== "snack") why.push(`${slotLabel(bySlot)} is already logged, so this is a snack.`);
  return {
    slot, mode: "meal",
    headline: `${slotLabel(slot)}: about ${carbs} g carbs${protein ? ` and ${protein} g protein` : ""}`,
    why, ideas, carbsG: carbs, proteinG: protein,
  };
}

export function suggestEatNow(x: EatNowInput): EatNow {
  const s = core(x);
  return { ...s, fromMenu: s.carbsG === 0 && s.proteinG <= 20 && s.mode === "late" ? [] : pickFromMenu(x.menu ?? [], s.slot, s.carbsG, s.proteinG, s.mode) };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const minutesNow = (d: Date) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d).split(":").map(Number);
  return (h % 24) * 60 + m;
};

export async function getEatNow(now = new Date()): Promise<EatNow> {
  const today = londonDate(now);
  const [sessions, acts, days, meals, menu] = await Promise.all([
    db().select().from(schema.runnaSessions).where(and(gte(schema.runnaSessions.date, today), lte(schema.runnaSessions.date, addDays(today, 1)))).orderBy(asc(schema.runnaSessions.date)),
    activities(today, today).catch(() => [] as ActivitySummary[]),
    daySummaries(addDays(today, -30), today).catch(() => [] as DaySummary[]),
    mealsOn(today),
    loadMenu(),
  ]);
  const runsToday = sessions.filter((s) => s.date === today && !["stretch", "strength"].includes(s.kind));
  const weightKg = [...days].reverse().map((d) => num(d.body?.weight_kg)).find((w) => w !== null) ?? 75;
  const t = targets(dayType(runsToday.map((s) => s.kind), sessions.filter((s) => s.date !== today).map((s) => s.kind)), weightKg);
  const ranToday = acts.some((a) => /running/.test(a.type ?? ""));
  const done = acts.filter((a) => a.start_local).map((a) => ({
    kind: (/running/.test(a.type ?? "") ? "run" : (a.type ?? "").includes("strength") ? "gym" : "other") as "run" | "gym" | "other",
    title: a.name ?? a.type ?? "Workout",
    endMin: toMin(a.start_local!.slice(11, 16)) + Math.round(a.duration_min ?? 0),
    durationMin: Math.round(a.duration_min ?? 0), distanceKm: a.distance_km ?? null,
  }));
  return suggestEatNow({
    nowMin: minutesNow(now), type: t.type, typeLabel: t.label, carbsG: t.carbsG, weightKg,
    todo: runsToday.filter((s) => !s.completed && !ranToday).map((s) => ({ title: s.title, kind: s.kind, durationMin: s.durationMin })),
    done, meals, menu,
  });
}
