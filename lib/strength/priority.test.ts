import { describe, expect, it } from "vitest";
import { defaultSession, sessionItems, toExercise } from "../strength-templates";
import { fitToTime, total, } from "../workout-time";
import { MUSCLES, type MuscleStatus } from "../muscles";
import { BANNED } from "../coach/substitutions";
import { dropOrder, NEVER_CUT } from "./priority";

const t = { lower: defaultSession("lower"), upper: defaultSession("upper"), full: defaultSession("full") };
const ex = (k: "lower" | "upper" | "full" | "a" | "b") => sessionItems(k, t).map((i) => toExercise(i, []));
const fit = { light: false, hardRunToday: null, legsLight: false, tired: false };

/** Every muscle on target, except the ones named. */
const status = (over: Partial<Record<string, MuscleStatus["state"]>>): MuscleStatus[] =>
  MUSCLES.map((m) => ({ key: m.key, label: m.label, legs: m.legs, why: m.why, sets: over[m.key] === "high" ? 11 : over[m.key] === "low" ? 1 : 6,
    target: [4, 8], last: null, lastSets: 0, state: over[m.key] ?? "ok", note: "" }));

describe("trim by priority (C4)", () => {
  for (const minutes of [30, 45, 60] as const) {
    for (const k of ["lower", "upper", "full", "a", "b"] as const) {
      it(`${k} at ${minutes} min keeps every never-cut lift and stays near the budget`, () => {
        const r = fitToTime(ex(k), minutes, fit);
        for (const e of ex(k).filter((x) => NEVER_CUT.test(x.name))) expect(r.exercises.some((x) => x.name === e.name), e.name).toBe(true);
        if (minutes < 60) expect(total(r.exercises, false)).toBeLessThanOrEqual(minutes + 6);
      });
    }
  }

  it("Strength B at 30 min: core moves into the hip-thrust rests before anything is dropped", () => {
    const r = fitToTime(ex("b"), 30, fit);
    const abs = r.exercises.find((e) => /^abs:/i.test(e.name));
    expect(abs?.inRests).toMatch(/hip thrust/i);
    expect(r.notes[0]).toMatch(/in the rests of hip thrust/i);
  });

  it("Upper with shoulders and core under target and arms over: arms go, shoulders and core stay", () => {
    const st = status({ shoulders: "low", core: "low", arms: "high" });
    const r = fitToTime(ex("upper"), 30, { ...fit, status: st });
    expect(r.exercises.some((e) => /shoulder press/i.test(e.name))).toBe(true);
    expect(r.exercises.some((e) => /^abs:/i.test(e.name))).toBe(true);
    expect(r.exercises.some((e) => /preacher|pushdown/i.test(e.name))).toBe(false);
    expect(r.notes.join(" ")).toMatch(/arms already 11 sets this week, above 8/);
  });

  it("never drops an under-target row while an over-target row remains", () => {
    const st = status({ shoulders: "low", core: "low", arms: "high", back: "high" });
    for (const k of ["upper", "b", "full"] as const) {
      const order = dropOrder(ex(k), st);
      const firstLow = order.findIndex((s) => s.low.length > 0);
      const lastHigh = order.map((s) => s.high.length > 0 && !s.low.length).lastIndexOf(true);
      if (firstLow >= 0 && lastHigh >= 0) expect(lastHigh, k).toBeLessThan(firstLow);
    }
  });

  it("cuts a set before dropping a row the intro called a priority, and says so when one has to go", () => {
    const st = status({ chest: "low", back: "low" });
    const r45 = fitToTime(ex("full"), 45, { ...fit, status: st });
    expect(r45.exercises.some((e) => /pull-ups/i.test(e.name))).toBe(true);
    const r30 = fitToTime(ex("full"), 30, { ...fit, status: st });
    for (const n of r30.notes.join(" ").match(/dropped ([^.]*)/)?.[1].split(", ") ?? []) expect(r30.exercises.some((e) => e.name.includes(n.replace(/ \(.*$/, ""))), n).toBe(false);
    if (!r30.exercises.some((e) => /bench/i.test(e.name))) expect(r30.notes.join(" ")).toMatch(/(Chest and back|Back and chest) are short this week.*first next session/);
  });

  it("the trim note names what was dropped and why", () => {
    const r = fitToTime(ex("upper"), 30, fit);
    expect(r.notes.join(" ")).toMatch(/^.*30 minutes: main lifts first, dropped .*\(arms go first\)/);
  });

  it("no banned exercise is ever added at 60+", () => {
    for (const k of ["lower", "upper", "full", "a", "b"] as const) {
      for (const e of fitToTime(ex(k), 60, fit).exercises) for (const b of BANNED) expect(b.match.test(e.name), e.name).toBe(false);
    }
  });
});
