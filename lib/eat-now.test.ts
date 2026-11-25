import { describe, expect, it } from "vitest";
import { suggestEatNow, type EatNowInput } from "./eat-now";

const base: EatNowInput = { nowMin: 8 * 60, type: "easy", typeLabel: "Easy day", carbsG: [375, 375], weightKg: 75, todo: [], done: [], meals: [] };
const NUTS = /peanut|almond|cashew|walnut|hazelnut|pecan|pistachio|granola|pesto|satay|nutella|marzipan|praline/i;

describe("suggestEatNow", () => {
  it("picks the meal from the clock", () => {
    expect(suggestEatNow(base).slot).toBe("breakfast");
    expect(suggestEatNow({ ...base, nowMin: 13 * 60 }).slot).toBe("lunch");
    expect(suggestEatNow({ ...base, nowMin: 16 * 60 }).slot).toBe("snack");
    expect(suggestEatNow({ ...base, nowMin: 19 * 60 }).slot).toBe("dinner");
  });

  it("turns a meal already logged into a snack", () => {
    const s = suggestEatNow({ ...base, nowMin: 13 * 60, meals: [{ slot: "lunch", time: "12:30", title: "Wrap", carbsG: null, proteinG: null }] });
    expect(s.slot).toBe("snack");
    expect(s.why.join(" ")).toMatch(/Lunch is already logged/);
  });

  it("puts recovery first right after a run", () => {
    const s = suggestEatNow({ ...base, nowMin: 9 * 60, done: [{ kind: "run", title: "Easy run", endMin: 8 * 60 + 40, durationMin: 55, distanceKm: 10 }] });
    expect(s.mode).toBe("recovery");
    expect(s.proteinG).toBe(35);
    expect(s.why[0]).toMatch(/20 min ago/);
  });

  it("drops recovery once something is logged after the run", () => {
    const s = suggestEatNow({ ...base, nowMin: 9 * 60, done: [{ kind: "run", title: "Easy run", endMin: 8 * 60 + 40, durationMin: 55, distanceKm: 10 }],
      meals: [{ slot: "breakfast", time: "08:50", title: "Porridge", carbsG: 80, proteinG: 20 }] });
    expect(s.mode).toBe("meal");
  });

  it("fuels a quality session still to come at breakfast", () => {
    const s = suggestEatNow({ ...base, type: "quality", typeLabel: "Quality day", carbsG: [525, 525], todo: [{ title: "Intervals 8x800", kind: "intervals", durationMin: 60 }] });
    expect(s.mode).toBe("pre-run");
    expect(s.carbsG).toBe(75);
  });

  it("makes dinner carb-heavy before a long run", () => {
    const s = suggestEatNow({ ...base, nowMin: 19 * 60, type: "pre-long", typeLabel: "Day before long run", carbsG: [525, 675] });
    expect(s.ideas[0]).toMatch(/rice or pasta/);
    expect(s.why.join(" ")).toMatch(/Long run tomorrow/);
  });

  it("spreads what's left when grams are logged", () => {
    const s = suggestEatNow({ ...base, nowMin: 19 * 60, meals: [
      { slot: "breakfast", time: "08:00", title: "Porridge", carbsG: 90, proteinG: 25 },
      { slot: "lunch", time: "13:00", title: "Rice bowl", carbsG: 110, proteinG: 40 },
    ] });
    expect(s.why[0]).toMatch(/200 g carbs logged/);
    expect(s.carbsG).toBeGreaterThan(0);
    expect(s.carbsG).toBeLessThanOrEqual(140);
  });

  it("is gentle late at night after dinner", () => {
    const s = suggestEatNow({ ...base, nowMin: 22 * 60 + 30, meals: [{ slot: "dinner", time: "19:30", title: "Salmon", carbsG: null, proteinG: null }] });
    expect(s.mode).toBe("late");
    expect(s.carbsG).toBe(0);
  });

  it("never suggests nuts", () => {
    for (const type of ["rest", "easy", "quality", "pre-long", "long"] as const)
      for (let h = 6; h < 24; h++) {
        const s = suggestEatNow({ ...base, type, nowMin: h * 60, done: h === 10 ? [{ kind: "gym", title: "Gym", endMin: 9 * 60 + 30, durationMin: 50, distanceKm: null }] : [] });
        for (const i of s.ideas) expect(i).not.toMatch(NUTS);
      }
  });
});
