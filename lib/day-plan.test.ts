import { describe, expect, it } from "vitest";
import { buildDayPlan, type PlanInput } from "./day-plan";
import type { MenuItem } from "./meals-list";

const item = (id: number, slot: MenuItem["slot"], title: string, carbsG: number, proteinG: number, fatG = 5, details: string | null = null): MenuItem =>
  ({ id, slot, title, details, carbsG, proteinG, fatG, kcal: null });

const menu: MenuItem[] = [
  item(1, "fuel", "Pre-run bagel with honey", 62, 9, 2), item(2, "fuel", "SiS gel", 40, 0, 0), item(3, "snack", "Rice cakes and honey", 41, 3, 1),
  item(4, "breakfast", "Protein porridge + 2 toast", 115, 33, 7), item(5, "breakfast", "Kefir pot and banana", 62, 31, 4),
  item(6, "lunch", "Farmer J 2 bases", 108, 41, 25), item(7, "lunch", "Leon black bean box", 84, 40, 23, "12 g fibre: not the day before a long run"),
  item(8, "lunch", "Joe's Club", 52, 40, 24),
  item(9, "snack", "Pre-gym rice cakes and biltong", 67, 17, 3), item(10, "snack", "Skyr and banana", 31, 17, 0),
  item(11, "dinner", "Bolognese 3 fists", 207, 64, 17), item(12, "dinner", "Salmon rice 2 fists", 104, 40, 18), item(13, "dinner", "Chicken breast", 0, 45, 9, "Protein only"),
  item(14, "dinner", "Beef chilli and black beans", 130, 55, 13, "Beans are high fibre"), item(15, "dinner", "Takeaway pizza (Friday)", 110, 35, 28, "Friday"),
];
const base: PlanInput = {
  date: "2026-11-25", weekday: 3, type: "quality", typeLabel: "Quality day", carbsG: [525, 525], weightKg: 75,
  runs: [{ title: "1km Repeats 10km", kind: "intervals", durationMin: 60, done: false }], gymToday: true,
  meals: [], history: [], weightChangeKg: null, menu,
};

describe("buildDayPlan", () => {
  it("plans fuel, then four meals, with the biggest at dinner", () => {
    const p = buildDayPlan(base);
    expect(p.rows.map((r) => r.key)).toEqual(["pre-run", "breakfast", "lunch", "snack", "dinner"]);
    expect(p.rows[0].options[0].title).toBe("Pre-run bagel with honey");
    const dinner = p.rows.find((r) => r.key === "dinner")!;
    expect(dinner.carbsG).toBeGreaterThan(p.rows.find((r) => r.key === "lunch")!.carbsG);
    expect(dinner.options[0].title).not.toBe("Chicken breast");
    expect(p.rows.find((r) => r.key === "snack")!.when).toMatch(/before the gym/);
  });

  it("skips pre-run fuel on an easy short run and when the run is done", () => {
    expect(buildDayPlan({ ...base, type: "easy", runs: [{ title: "Easy 8k", kind: "easy", durationMin: 45, done: false }] }).rows[0].key).toBe("breakfast");
    expect(buildDayPlan({ ...base, runs: [{ ...base.runs[0], done: true }] }).rows[0].key).toBe("breakfast");
  });

  it("keeps high-fibre food away from the day before a long run", () => {
    const p = buildDayPlan({ ...base, type: "pre-long", typeLabel: "Day before long run", runs: [], gymToday: false });
    const titles = p.rows.flatMap((r) => r.options.map((o) => o.title));
    expect(titles).not.toContain("Leon black bean box");
    expect(titles).not.toContain("Beef chilli and black beans");
    expect(p.notes.join(" ")).toMatch(/Long run tomorrow/);
  });

  it("uses what's logged and spreads the rest", () => {
    const p = buildDayPlan({ ...base, meals: [{ slot: "breakfast", title: "Porridge", carbsG: 115, proteinG: 33 }] });
    const b = p.rows.find((r) => r.key === "breakfast")!;
    expect(b.logged).toHaveLength(1);
    expect(b.options).toEqual([]);
  });

  it("leans higher when logged days come in short, and says so", () => {
    const history = [1, 2, 3].map((i) => ({ date: `2026-11-2${i}`, target: 500, carbsG: 380, mealsWithCarbs: 4, titles: [] }));
    const a = buildDayPlan(base), b = buildDayPlan({ ...base, history });
    expect(b.notes.join(" ")).toMatch(/24% under target/);
    expect(b.rows.find((r) => r.key === "dinner")!.carbsG).toBeGreaterThan(a.rows.find((r) => r.key === "dinner")!.carbsG);
  });

  it("only offers Friday pizza on a Friday", () => {
    const fri = buildDayPlan({ ...base, weekday: 5, type: "pre-long", runs: [], gymToday: false });
    const wed = buildDayPlan({ ...base, type: "pre-long", runs: [], gymToday: false });
    expect(fri.rows.find((r) => r.key === "dinner")!.options.map((o) => o.title)).toContain("Takeaway pizza (Friday)");
    expect(wed.rows.find((r) => r.key === "dinner")!.options.map((o) => o.title)).not.toContain("Takeaway pizza (Friday)");
  });

  it("adds during-run fuel for a long run", () => {
    const p = buildDayPlan({ ...base, type: "long", runs: [{ title: "Long run 28km", kind: "long", durationMin: 140, done: false }] });
    expect(p.duringRun).toMatch(/4 gels/);
    expect(p.rows[0].carbsG).toBe(115);
  });
});
