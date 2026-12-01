/**
 * H1: a logged Hevy workout against the session that was planned, exercise by exercise.
 * Each plan part is found in the log by its Hevy name (or the plan's Hevy pattern). A plan lift that is missing,
 * with a known substitute logged instead (the C2 substitution table), is a swap: the note composer is pre-filled.
 * Pure.
 */
import { findPlanExercise } from "../coach/substitutions";
import { hevyPattern } from "../strength-templates";
import type { GymRow } from "./format";

export type Logged = { name: string; sets: string[] };
export type VsRow = {
  hevy: string; planned: string | null; done: string[] | null;
  status: "done" | "missed" | "swapped" | "extra";
  /** For a swapped row: what was done instead. */
  instead?: { name: string; sets: string[] };
};
export type VsPlan = { rows: VsRow[]; swap: { planned: string; done: string } | null; doneCount: number; plannedCount: number };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function plannedVsDone(plan: GymRow[], logged: Logged[]): VsPlan {
  const used = new Set<number>();
  const take = (i: number) => { used.add(i); return logged[i]; };
  const parts = plan.flatMap((r) => r.lines);
  // Pass 1: exact Hevy names, then the plan's pattern.
  const found = parts.map((l) => {
    let i = logged.findIndex((x, j) => !used.has(j) && same(x.name, l.hevy));
    const re = hevyPattern(l.plan);
    if (i < 0 && re) i = logged.findIndex((x, j) => !used.has(j) && re.test(x.name));
    return i >= 0 ? take(i) : null;
  });
  // Pass 2: a missing plan lift with a substitute in the log.
  let swap: VsPlan["swap"] = null;
  const rows: VsRow[] = [];
  parts.forEach((l, k) => {
    const hit = found[k];
    if (hit) { rows.push({ hevy: l.hevy, planned: l.sets, done: hit.sets, status: "done" }); return; }
    if (/warm-?up/i.test(l.plan)) return; // a warm-up not logged isn't a miss worth showing
    const p = findPlanExercise(l.plan);
    const subs = p ? [...p.good, ...p.partial] : [];
    const i = logged.findIndex((x, j) => !used.has(j) && subs.some((s) => s.match.test(x.name)));
    if (i >= 0 && p) {
      const x = take(i);
      swap ??= { planned: p.name, done: x.name };
      rows.push({ hevy: l.hevy, planned: l.sets, done: null, status: "swapped", instead: x });
      return;
    }
    rows.push({ hevy: l.hevy, planned: l.sets, done: null, status: "missed" });
  });
  logged.forEach((x, j) => { if (!used.has(j) && !/^warm ?up$/i.test(x.name)) rows.push({ hevy: x.name, planned: null, done: x.sets, status: "extra" }); });
  const counted = rows.filter((r) => r.status !== "extra");
  return { rows, swap, doneCount: counted.filter((r) => r.status === "done").length, plannedCount: counted.length };
}
