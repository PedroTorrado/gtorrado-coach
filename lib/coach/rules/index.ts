/**
 * Rules: pure functions from metrics (and the day's plan) to findings. Thresholds are GT's back-off rules from
 * knowledge/strength-and-recovery-plan.md. Garmin's readiness score alone never triggers anything.
 */
import { render, SEVERITY_ORDER, type Finding, type PlanContext } from "../engine";
import type { Metrics } from "../../metrics";
import { byId } from "../templates";

const QUALITY = ["tempo", "intervals", "threshold", "race"];

export type Rule = (m: Metrics, c: PlanContext) => Finding | null;

export const hrvLowRule: Rule = (m) => (m.hrv.daysOff >= 3
  ? { id: "hrv-low-3d", severity: "warning", template: "recovery.hrv-low", area: "recovery", action: { kind: "swap-strength", from: "Full body", to: "Upper + leg curl" } } : null);

export const rhrHighRule: Rule = (m) => (m.rhr.daysOff >= 3
  ? { id: "rhr-high-3d", severity: "warning", template: "recovery.rhr-high", area: "recovery", action: { kind: "swap-strength", from: "Full body", to: "Upper + leg curl" } } : null);

export const shortSleepRule: Rule = (m) => (m.sleep.shortRun >= 2
  ? { id: "sleep-short-2n", severity: "warning", template: "recovery.short-sleep", area: "recovery", action: { kind: "swap-strength", from: "Full body", to: "Upper + leg curl" } } : null);

/** RHR 5+ bpm over baseline this morning (before it becomes a 3-day run). */
export const rhrUpRule: Rule = (m) => (m.rhr.daysOff < 3 && m.rhr.today !== null && m.rhr.baseline !== null && m.rhr.today >= m.rhr.baseline + 5
  ? { id: "rhr-up", severity: "watch", template: "recovery.rhr-up", area: "recovery", action: { kind: "none" } } : null);

/** "Heavy legs" on an easy-run check-in (C6). */
export const heavyLegsRule: Rule = (_m, c) => (c.lastRun?.legs === "heavy" && ["easy", "other"].includes(c.lastRun.kind)
  ? { id: "heavy-legs", severity: "warning", template: "recovery.heavy-legs", area: "run", action: { kind: "none" } } : null);

/** A niggle that changes gait: stop, and see a physio (Bupa). Overrides everything. */
export const gaitPainRule: Rule = (_m, c) => (c.lastRun?.changesGait
  ? { id: "pain-gait", severity: "stop", template: "pain.gait", area: "run", action: { kind: "see-professional", who: "a physio via Bupa" } } : null);

const rhrUpToday = (m: Metrics) => m.rhr.today !== null && m.rhr.baseline !== null && m.rhr.today >= m.rhr.baseline + 5;

/** A quality run on a day recovery is off: offer the easy swap (a card, never automatic). */
export const swapQualityRule: Rule = (m, c) => {
  const off = m.hrv.daysOff >= 3 || m.rhr.daysOff >= 3 || rhrUpToday(m) || m.sleep.shortRun >= 2 || c.lastRun?.legs === "heavy";
  if (!off || !c.run || c.run.done || !QUALITY.includes(c.run.kind)) return null;
  return { id: "swap-quality", severity: "warning", template: "recovery.hrv-low", area: "run",
    action: { kind: "swap-run", from: c.run.title, to: `${c.run.km ? Math.round(c.run.km) : 10} km easy` } };
};

export const sleepBelowRule: Rule = (m) => (m.sleep.avg7H !== null && m.sleep.avg7H < m.sleep.targetH - 0.2
  ? { id: "sleep-below-target", severity: "watch", template: "recovery.sleep-below-target", area: "recovery",
    action: m.wake.bedtimeMin !== null ? { kind: "bedtime", at: String(m.wake.bedtimeMin) } : { kind: "none" } } : null);

export const weightStaleRule: Rule = (m) => (m.weight.stale
  ? { id: "weight-stale", severity: "info", template: "body.weight-stale", area: "body", action: { kind: "weigh-in" } } : null);

export const RULES: Rule[] = [gaitPainRule, hrvLowRule, rhrHighRule, rhrUpRule, heavyLegsRule, shortSleepRule, swapQualityRule, sleepBelowRule, weightStaleRule];

export function findings(m: Metrics, c: PlanContext): Finding[] {
  if (c.recoveryWeek) return []; // no targets in a recovery week; Today shows the recovery numbers instead
  const out = RULES.map((r) => r(m, c)).filter((x): x is Finding => x !== null);
  return out.sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
}

export type Said = Finding & { text: string };

/** Findings with their message, dropping any the data can't fill. */
export function said(m: Metrics, c: PlanContext): Said[] {
  return findings(m, c).flatMap((x) => {
    const t = byId(x.template);
    const text = t ? render(t, m, c, `${c.date}:${x.id}`) : null;
    return text ? [{ ...x, text }] : [];
  });
}

export type Tone = "go" | "easy" | "rest";

/** The day's headline call: one sentence, one colour. */
export function headline(m: Metrics, c: PlanContext, fs: Finding[] = findings(m, c)): { tone: Tone; text: string; template: string } {
  const stop = fs.some((x) => x.severity === "stop");
  const warn = fs.some((x) => x.severity === "warning");
  const runDone = !c.run || c.run.done, gymDone = !c.gym || c.gym.done;
  const id = c.recoveryWeek ? "headline.recovery-week"
    : stop ? "headline.recover" : warn ? "headline.gentle"
      : (c.run || c.gym) && runDone && gymDone ? "headline.done"
        : c.run && !c.run.done && QUALITY.includes(c.run.kind) ? "headline.key"
          : c.run && !c.run.done && c.run.kind === "long" ? "headline.long"
            : c.run && !c.run.done ? "headline.easy" : "headline.rest";
  const text = render(byId(id)!, m, c) ?? "";
  return { tone: stop ? "rest" : warn || c.recoveryWeek ? "easy" : "go", text, template: id };
}
