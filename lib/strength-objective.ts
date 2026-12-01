/** GT's objective for the strength block, in their own words. Saved in settings; the plan doc's summary until GT edits it. */
import { getSetting, setSetting } from "./settings";

export type Objective = { goal: string; details: string; custom: boolean };

export const DEFAULT_OBJECTIVE: Objective = {
  goal: "Support the marathon plan: avoid injuries and help my running performance improve.",
  details: "Alongside: upper-body training to keep muscle mass, and visible abs.\nSecondary, less important now: a stronger bench press.\nRules: no deadlifts or RDLs; Bulgarian split squats only light while learning them. Legs never to failure.",
  custom: false,
};

const KEY = "strength_objective";

export async function getObjective(): Promise<Objective> {
  const raw = await getSetting(KEY).catch(() => null);
  if (!raw) return DEFAULT_OBJECTIVE;
  try { const o = JSON.parse(raw); return { goal: String(o.goal || DEFAULT_OBJECTIVE.goal), details: String(o.details ?? ""), custom: true }; } catch { return DEFAULT_OBJECTIVE; }
}

export async function saveObjective(goal: string, details: string) {
  await setSetting(KEY, JSON.stringify({ goal, details }));
}
