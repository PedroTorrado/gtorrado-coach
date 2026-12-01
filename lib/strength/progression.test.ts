import { describe, expect, it } from "vitest";
import { capKg, prescribe, prescribeTarget, stepFor, type PastSession } from "./progression";

const s = (date: string, sets: [number, number][], x: Partial<PastSession> = {}): PastSession =>
  ({ date, sets: sets.map(([kg, reps]) => ({ kg, reps })), rpe: null, heavy: false, pain: false, ...x });

describe("next loads from the strength doc's table", () => {
  it("hip thrust 4x8: 85 after 80×10, not the template's 100", () => {
    const r = prescribe("Hip thrust (machine)", "4x8 @ 100", [s("2026-11-26", [[60, 10], [80, 8], [80, 10], [80, 10]])])!;
    expect(r.load).toBe(85);
    expect(r.why).toBe("Last: 80×10 → today 4×8 @ 85 (+5 kg).");
  });
  it("back squat 3x5: 82.5 after 80×5", () => {
    expect(prescribe("Back squat", "3x5 @ 82.5", [s("2026-11-23", [[20, 20], [60, 10], [80, 5]])])!.load).toBe(82.5);
  });
  it("bench top set 82.5×5 after 80×5, back-off sets scaled", () => {
    const r = prescribeTarget("Bench press", "1x4-5 @ 85 + 2x6 @ 80", [s("2026-11-24", [[60, 12], [70, 8], [80, 5], [70, 8]])])!;
    expect(r.load).toBe(82.5);
    expect(r.target).toBe("1x4-5 @ 82.5 + 2x6 @ 77.5");
  });
  it("DB step-ups (pair total): 28 after 24×20 (≈10/leg)", () => {
    expect(prescribe("DB step-ups", "3x8/leg @ 32", [s("2026-11-30", [[24, 16], [24, 18], [24, 20]])])!.load).toBe(28);
  });
  it("incline DB press (pair): 64 after 60×8", () => {
    expect(prescribe("Incline DB press", "3x6-8 @ 52-56 total", [s("2026-11-29", [[40, 15], [52, 12], [60, 8], [60, 8]])])!.load).toBe(64);
  });
});

describe("caps and holds", () => {
  it("never raises after a heavy session or pain", () => {
    const h = [s("2026-11-26", [[80, 10], [80, 10]], { heavy: true })];
    expect(prescribe("Hip thrust", "4x8", h)!.load).toBe(80);
    expect(prescribe("Hip thrust", "4x8", [s("2026-11-26", [[80, 10]], { pain: true })])!.why).toMatch(/pain last time/);
  });
  it("RPE 9+ holds the weight", () => {
    expect(prescribe("Back squat", "3x5", [s("2026-11-23", [[80, 5], [80, 5]], { rpe: 9 })])!.load).toBe(80);
  });
  it("misses reps: same weight", () => {
    expect(prescribe("Lat pulldown", "3x8", [s("2026-11-24", [[65, 8], [70, 7], [70, 6]])])!.load).toBe(70);
  });
  it("RPE 6 allows up to 7.5%, but never more than 5 kg", () => {
    expect(capKg("Back squat", 80, true)).toBe(5);
    expect(capKg("Back squat", 40, true)).toBe(2.5);
    expect(capKg("Leg press", 200, true)).toBe(5);
  });
  it("back-test: over many histories, the jump never passes the cap", () => {
    const names = ["Back squat", "Hip thrust (machine)", "DB step-ups", "Incline DB press", "One-arm DB row", "Seated calf raise", "Lying leg curl"];
    for (const name of names) for (let kg = 20; kg <= 140; kg += 7.5) for (let reps = 3; reps <= 20; reps += 3) for (const rpe of [null, 5, 6, 7, 8, 9, 10]) {
      for (const target of ["3x5", "4x8", "3x10", "3x6-8"]) {
        const r = prescribe(name, target, [s("2026-11-30", [[kg, reps], [kg, reps], [kg, reps]], { rpe }), s("2026-11-23", [[kg * 0.9, reps + 2]], { rpe: 7 })]);
        if (!r) continue;
        const easy = rpe !== null && rpe <= 6;
        expect(r.up, `${name} ${kg}×${reps} @${rpe} → ${target}: ${r.why}`).toBeLessThanOrEqual(capKg(name, kg, easy) + 1e-9);
        expect(r.up).toBeLessThanOrEqual(5);
        if (rpe !== null && rpe >= 9) expect(r.up).toBeLessThanOrEqual(0);
      }
    }
  });
  it("steps: bar and machines 2.5, dumbbell pairs 4, one-arm row 2", () => {
    expect([stepFor("Back squat"), stepFor("Incline DB press"), stepFor("One-arm DB row")]).toEqual([2.5, 4, 2]);
  });
});
