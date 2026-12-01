/**
 * The coach engine (C1): rules turn metrics into findings, templates turn findings into short coach messages.
 * No LLM. Every number in a message comes from a template's `slots`, which can only read the metrics service's output
 * (and the day's plan for session names), so two messages can never disagree about a number.
 *
 * Voice (every template): 40 words at most, headline first then the reason, one message one action,
 * specific numbers, never vague praise, never nuts.
 */
import type { Metrics } from "../metrics";

/** The day's plan, for session names and timing. Not numbers about GT: those live in Metrics. */
export type PlanContext = {
  date: string;
  /** Hour of the day in London, 0-23. */
  hour: number;
  run: { title: string; kind: string; km: number | null; easyPaceLimit: string | null; done: boolean } | null;
  tomorrowRun: { title: string; kind: string } | null;
  gym: { title: string; done: boolean } | null;
  tomorrowGym: { title: string } | null;
  /** A recovery or holiday week: no strength targets. */
  recoveryWeek: boolean;
  /** The latest run's check-in (C6), when it was yesterday or today: heavy legs and niggles feed the readiness rules (C9). */
  lastRun?: { title: string; kind: string; legs: "fresh" | "ok" | "heavy" | null; niggle: "none" | "little" | "yes" | null; where: string; changesGait: boolean | null } | null;
};

export type Severity = "info" | "watch" | "warning" | "stop";
export const SEVERITY_ORDER: Severity[] = ["stop", "warning", "watch", "info"];

/** What a finding asks GT to do. `swap` actions render as an Accept / Edit / Decline card. */
export type Action =
  | { kind: "swap-run"; from: string; to: string }
  | { kind: "swap-strength"; from: string; to: string }
  | { kind: "see-professional"; who: string }
  | { kind: "bedtime"; at: string }
  | { kind: "weigh-in" }
  | { kind: "none" };

export type Finding = { id: string; severity: Severity; template: string; action: Action; area: "recovery" | "run" | "strength" | "food" | "body" | "plan" };

export type Template<S> = {
  id: string;
  /** Pulls the slot values from metrics (and the plan). Null when the message can't be filled honestly. */
  slots: (m: Metrics, c: PlanContext) => S | null;
  /** Several wordings, rotated by day so the coach doesn't sound robotic. */
  variants: ((s: S) => string)[];
};

export type AnyTemplate = Template<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function define<S>(t: Template<S>): Template<S> { return t; }

/** Stable small hash, so the same day always gets the same wording. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function render<S>(t: Template<S>, m: Metrics, c: PlanContext, seed = c.date): string | null {
  const s = t.slots(m, c);
  if (s === null) return null;
  return t.variants[hash(`${t.id}:${seed}`) % t.variants.length](s).replace(/\s+/g, " ").trim();
}

// ---------- Formatting for slots: one way to write each kind of number ----------

export const f = {
  h: (x: number) => `${x.toFixed(1)} h`,
  ms: (x: number) => `${Math.round(x)} ms`,
  bpm: (x: number) => `${Math.round(x)} bpm`,
  km: (x: number) => `${Number.isInteger(x) ? x : x.toFixed(1)} km`,
  kg: (x: number) => `${x.toFixed(1)} kg`,
  pts: (x: number) => x.toFixed(1),
  signed: (x: number, digits = 1) => `${x > 0 ? "+" : x < 0 ? "−" : "±"}${Math.abs(x).toFixed(digits)}`,
  /** 10560 -> "2:56" */
  hm: (secs: number) => `${Math.floor(secs / 3600)}:${String(Math.floor((secs % 3600) / 60)).padStart(2, "0")}`,
  /** 1360 -> "22:40" */
  clock: (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`,
  nights: (n: number) => `${n} night${n === 1 ? "" : "s"}`,
  days: (n: number) => `${n} day${n === 1 ? "" : "s"}`,
};

export const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
