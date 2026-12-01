/**
 * Every target the app coaches against, in one place (C1). Stored as one JSON value in app.settings ("targets"),
 * merged over these defaults, so every screen and every coach message reads the same numbers.
 * Sources: knowledge/nutrition-plan.md and strength-and-recovery-plan.md (1 Dec 2026).
 */
import type { DayType } from "./nutrition";

export type TierKey = "must" | "goal" | "stretch";
export type MarathonTier = { key: TierKey; label: string; secs: number };

export type Targets = {
  /** Hours asleep a night (not in bed). */
  sleepH: number;
  /** Minutes GT takes to fall asleep: bedtime = wake - sleep target - this. */
  fallAsleepMin: number;
  /** London: minimum, goal and stretch. */
  marathon: MarathonTier[];
  proteinG: [number, number];
  proteinServings: number;
  /** Carbs per kg of body weight by day type, [low, high]. */
  carbsGPerKg: Record<DayType | "recovery", [number, number]>;
  /** Used when there is no weight entry at all. */
  fallbackWeightKg: number;
  /** Share of running time that should be easy, [low, high]. */
  easyShare: [number, number];
};

export const DEFAULT_TARGETS: Targets = {
  sleepH: 7.5,
  fallAsleepMin: 20,
  marathon: [
    { key: "must", label: "Minimum", secs: 3 * 3600 },
    { key: "goal", label: "Goal", secs: 2 * 3600 + 50 * 60 },
    { key: "stretch", label: "Stretch", secs: 2 * 3600 + 45 * 60 },
  ],
  proteinG: [130, 150],
  proteinServings: 4,
  carbsGPerKg: { rest: [4, 5], easy: [5, 5.3], quality: [7, 7], "pre-long": [7, 9], long: [7, 9], recovery: [4, 5] },
  fallbackWeightKg: 75.3,
  easyShare: [0.75, 0.85],
};

/** Pure: saved values over the defaults; anything malformed falls back. */
export function mergeTargets(raw: unknown): Targets {
  if (!raw || typeof raw !== "object") return DEFAULT_TARGETS;
  const r = raw as Partial<Targets>;
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && v >= lo && v <= hi ? v : d);
  const pair = (v: unknown, d: [number, number]): [number, number] =>
    Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number") && v[0] <= v[1] ? [v[0], v[1]] : d;
  const marathon = DEFAULT_TARGETS.marathon.map((t) => {
    const s = Array.isArray(r.marathon) ? r.marathon.find((x) => x?.key === t.key) : undefined;
    return { ...t, secs: num(s?.secs, t.secs, 2 * 3600, 5 * 3600) };
  });
  const carbs = { ...DEFAULT_TARGETS.carbsGPerKg };
  for (const k of Object.keys(carbs) as (keyof typeof carbs)[]) carbs[k] = pair(r.carbsGPerKg?.[k], carbs[k]);
  return {
    sleepH: num(r.sleepH, DEFAULT_TARGETS.sleepH, 5, 10),
    fallAsleepMin: num(r.fallAsleepMin, DEFAULT_TARGETS.fallAsleepMin, 0, 90),
    marathon,
    proteinG: pair(r.proteinG, DEFAULT_TARGETS.proteinG),
    proteinServings: num(r.proteinServings, DEFAULT_TARGETS.proteinServings, 1, 8),
    carbsGPerKg: carbs,
    fallbackWeightKg: num(r.fallbackWeightKg, DEFAULT_TARGETS.fallbackWeightKg, 40, 150),
    easyShare: pair(r.easyShare, DEFAULT_TARGETS.easyShare),
  };
}

export const TARGETS_KEY = "targets";

/** Server only: the saved targets (lazy import keeps this file usable from tests and client code). */
export async function getTargets(): Promise<Targets> {
  const { getSetting } = await import("./settings");
  const raw = await getSetting(TARGETS_KEY).catch(() => null);
  if (!raw) return DEFAULT_TARGETS;
  try { return mergeTargets(JSON.parse(raw)); } catch { return DEFAULT_TARGETS; }
}

export async function saveTargets(t: Partial<Targets>): Promise<Targets> {
  const { setSetting } = await import("./settings");
  const merged = mergeTargets({ ...(await getTargets()), ...t });
  await setSetting(TARGETS_KEY, JSON.stringify(merged));
  return merged;
}

/** "2:50" for 10200 seconds. */
export const hm = (secs: number) => `${Math.floor(secs / 3600)}:${String(Math.floor((secs % 3600) / 60)).padStart(2, "0")}`;
/** Pace per km for a marathon time, "4:01". Rounded down so sub-2:50 shows the pace that actually gets under it. */
export const marathonPace = (secs: number) => { const p = Math.floor(secs / 42.195); return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")}`; };
