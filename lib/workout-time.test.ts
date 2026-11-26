import { describe, expect, it } from "vitest";
import { defaultSession, sessionItems, toExercise } from "./strength-templates";
import { fitToTime, total } from "./workout-time";

const t = { lower: defaultSession("lower"), upper: defaultSession("upper"), full: defaultSession("full") };
const ex = (k: "lower" | "upper" | "full" | "a") => sessionItems(k, t).map((i) => toExercise(i, []));
const fit = { light: false, hardRunToday: null, legsLight: false, tired: false };

describe("fitToTime", () => {
  it("treats the 3-day plan sessions as about 45 minutes", () => {
    for (const k of ["lower", "upper", "full"] as const) expect(total(ex(k), false)).toBeGreaterThan(36), expect(total(ex(k), false)).toBeLessThan(52);
  });
  it("30 minutes drops accessories but keeps the warm-up and main lifts", () => {
    const r = fitToTime(ex("full"), 30, fit);
    expect(total(r.exercises, false)).toBeLessThanOrEqual(33);
    expect(r.exercises[0].name).toMatch(/warm/i);
    expect(r.exercises.some((e) => /hip thrust/i.test(e.name))).toBe(true);
    expect(r.notes[0]).toMatch(/^30 minutes/);
  });
  it("60+ adds runner extras, but no leg work after a hard run or when tired", () => {
    const r = fitToTime(ex("full"), 60, fit);
    expect(r.exercises.length).toBeGreaterThan(ex("full").length);
    expect(r.exercises.some((e) => /calf/i.test(e.name))).toBe(true);
    const hard = fitToTime(ex("full"), 60, { ...fit, hardRunToday: "Broken Miles" });
    expect(hard.exercises.some((e) => /calf|copenhagen|rdl|tibialis/i.test(e.name) && !ex("full").includes(e))).toBe(false);
    expect(hard.notes[0]).toMatch(/after today's Broken Miles/);
    expect(fitToTime(ex("full"), 60, { ...fit, tired: true }).exercises).toHaveLength(ex("full").length);
  });
  it("lower already has calves and Copenhagen, so 60+ adds something else", () => {
    const r = fitToTime(ex("lower"), 60, fit);
    expect(r.exercises.filter((e) => /calf/i.test(e.name))).toHaveLength(1);
  });
});
import { guideFor } from "./exercise-guide";
it("every extra has a how-to", () => {
  for (const n of ["Seated calf raise", "Copenhagen plank", "Single-leg RDL (dumbbell)", "Tibialis raise", "Pallof press", "Dead bug", "Side plank"]) expect(guideFor(n).length, n).toBeGreaterThan(0);
});
