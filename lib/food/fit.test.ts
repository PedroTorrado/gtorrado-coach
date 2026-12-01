import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDayPlan, type PlanInput } from "../day-plan";
import type { MenuItem } from "../meals-list";
import { targets, type DayType } from "../nutrition";
import { fitDay } from "./fit";

/** GT's real menu, from the seed migration. */
const sql = readFileSync(join(__dirname, "../../db/migrations/0004_seed_menu.sql"), "utf8");
const q = (v: string) => (v === "NULL" ? null : v.slice(1, -1).replace(/''/g, "'"));
const n = (v: string) => (v === "NULL" ? null : Number(v));
const MENU: MenuItem[] = [...sql.matchAll(/^\s*\((NULL|'\w+'), '((?:[^']|'')*)', (NULL|'(?:[^']|'')*'), (\d+|NULL), (\d+|NULL), (\d+|NULL), (\d+|NULL)\)/gm)]
  .map((m, i) => ({ id: i + 1, slot: q(m[1]) as MenuItem["slot"], title: q(m[2])!, details: q(m[3]), carbsG: n(m[4]), proteinG: n(m[5]), fatG: n(m[6]), kcal: n(m[7]) }));

const RUN: Record<DayType, PlanInput["runs"]> = {
  rest: [], easy: [{ title: "12km Easy Run", kind: "easy", durationMin: 72, done: false }],
  quality: [{ title: "800m Repeats", kind: "intervals", durationMin: 60, done: false }],
  "pre-long": [{ title: "10km Easy Run", kind: "easy", durationMin: 60, done: false }],
  long: [{ title: "23km Long Run", kind: "long", durationMin: 132, done: false }],
};

const day = (type: DayType, weekday: number, gym: boolean, weightKg = 75.3): PlanInput => {
  const t = targets(type, weightKg);
  return { date: "2026-12-02", weekday, type, typeLabel: t.label, carbsG: t.carbsG, weightKg, runs: RUN[type], gymToday: gym, meals: [], history: [], weightChangeKg: null, menu: MENU, proteinG: t.proteinG };
};

describe("meal plans add up (N3)", () => {
  it("the seed menu parses", () => expect(MENU.length).toBeGreaterThan(20));
  for (const type of ["rest", "easy", "quality", "pre-long", "long"] as DayType[]) {
    for (const weekday of [0, 1, 3, 5, 6]) {
      for (const gym of [false, true]) {
        it(`${type}, weekday ${weekday}${gym ? ", gym" : ""}: carbs within ±5%, protein in range`, () => {
          const p = buildDayPlan(day(type, weekday, gym));
          const mid = (p.carbsG[0] + p.carbsG[1]) / 2;
          expect(Math.abs(p.totals.carbsG - mid) / mid, `${p.totals.carbsG} vs ${mid}: ${p.rows.map((r) => `${r.key}=${r.options[0]?.title}${r.extras.map((e) => ` ${e.label}`).join("")}`).join(" | ")}`).toBeLessThanOrEqual(0.05);
          expect(p.fit.within).toBe(true);
          expect(p.totals.proteinG).toBeGreaterThanOrEqual(130 * 0.95);
          expect(p.totals.proteinG).toBeLessThanOrEqual(150 * 1.15);
        });
      }
    }
  }
  it("the totals are the chosen options plus extras", () => {
    const p = buildDayPlan(day("quality", 3, true));
    const sum = p.rows.reduce((s, r) => s + (r.options[0]?.carbsG ?? r.carbsG) + r.extras.reduce((a, e) => a + e.carbsG, 0), 0);
    expect(p.totals.carbsG).toBe(sum);
  });
  it("adds starch first", () => {
    const f = fitDay([{ key: "dinner", logged: false, carbsG: 100, proteinG: 50, options: [{ carbsG: 100, proteinG: 50 }] }, { key: "lunch", logged: false, carbsG: 50, proteinG: 90, options: [{ carbsG: 50, proteinG: 90 }] }], 200, [130, 150]);
    expect(f.extras[0].label).toMatch(/fist of rice/);
    expect(f.within).toBe(true);
  });
  it("never adds nuts", () => {
    for (const type of ["rest", "easy", "quality", "pre-long", "long"] as DayType[]) {
      const p = buildDayPlan(day(type, 3, true));
      for (const e of p.rows.flatMap((r) => r.extras)) expect(e.label).not.toMatch(/nut|almond|peanut/i);
    }
  });
});
