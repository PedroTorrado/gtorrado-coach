import { describe, expect, it } from "vitest";
import { nextAction, type NextActionInput } from "./next-action";

const base: NextActionInput = {
  hour: 6, run: { title: "800m Repeats", kind: "intervals", summary: "6 × 800 m at 3:35/km", km: 11.2, done: false },
  gym: { title: "Full Body", done: false }, tomorrowRun: { title: "12km Easy Run", kind: "easy" }, tomorrowGym: null,
  dayLabel: "Quality day", carbs: "527", bedtime: "22:40", runVerdict: "Even reps, last one the fastest.", recoveryWeek: false,
};

describe("the next action follows the day", () => {
  it("06:00, run to do: session, fuel and kit", () => {
    const a = nextAction(base);
    expect(a.key).toBe("pre-run");
    expect(a.lines.join(" ")).toMatch(/bagel/);
  });
  it("09:00, run done: recovery meal and the verdict", () => {
    const a = nextAction({ ...base, hour: 9, run: { ...base.run!, done: true } });
    expect(a.key).toBe("post-run");
    expect(a.lines.join(" ")).toMatch(/Even reps/);
  });
  it("16:00, run done this morning: the gym leads, not the run", () => {
    const a = nextAction({ ...base, hour: 16, run: { ...base.run!, done: true } });
    expect(a.key).toBe("pre-gym");
    expect(a.title).toBe("Full Body");
  });
  it("20:00: bedtime and tomorrow", () => {
    const a = nextAction({ ...base, hour: 20, run: { ...base.run!, done: true }, gym: { title: "Full Body", done: true } });
    expect(a.key).toBe("evening");
    expect(a.title).toBe("Bed by 22:40");
    expect(a.lines.join(" ")).toMatch(/Tomorrow: 12km Easy Run/);
  });
  it("wind-down: 45 min before bed, named after tomorrow's key session", () => {
    const a = nextAction({ ...base, hour: 21, run: { ...base.run!, done: true }, gym: null, tomorrowRun: { title: "800m Repeats", kind: "intervals" }, windDownNow: true });
    expect(a.eyebrow).toBe("Wind down now");
    expect(a.title).toBe("Bed by 22:40 for 800m Repeats");
  });
  it("long run tomorrow: low-fibre dinner", () => {
    const a = nextAction({ ...base, hour: 19, run: null, gym: null, tomorrowRun: { title: "23km Long Run", kind: "long" } });
    expect(a.lines.join(" ")).toMatch(/low-fibre/);
  });
  it("recovery week: no session pushed", () => expect(nextAction({ ...base, recoveryWeek: true }).key).toBe("recovery-week"));
  it("never mentions nuts", () => {
    for (const hour of [5, 9, 13, 16, 18, 21]) for (const done of [true, false]) {
      const a = nextAction({ ...base, hour, run: { ...base.run!, done } });
      expect([a.title, ...a.lines].join(" ")).not.toMatch(/\bnuts?\b|almond|peanut/i);
    }
  });
});
