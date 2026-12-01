import { describe, expect, it } from "vitest";
import { computeMetrics, type Metrics } from "../metrics";
import { DEFAULT_TARGETS } from "../targets";
import { addDays } from "../dates";
import { DEMO_TODAY, demoDays, demoPrediction, demoRuns } from "../demo/fixtures";
import { render, words, type PlanContext } from "./engine";
import { findings, headline, said } from "./rules";
import { TEMPLATES } from "./templates";

const wakes = Array.from({ length: 14 }, (_, i) => ({ date: addDays(DEMO_TODAY, -i), wakeMin: 6 * 60 + 30 }));
const base = computeMetrics({ date: DEMO_TODAY, targets: DEFAULT_TARGETS, days: demoDays(), acts: demoRuns(), weights: [], prediction: demoPrediction(), wakes });
/** The same week with HRV and resting HR off for 3 days and two short nights. */
const rough: Metrics = {
  ...base,
  hrv: { ...base.hrv, daysOff: 3, avg7: 44, trend: "down" },
  rhr: { ...base.rhr, daysOff: 3, today: 61 },
  sleep: { ...base.sleep, shortRun: 2, lastNightH: 5.6, avg7H: 6.2, nightsAtTarget: 1 },
};

const ctx = (x: Partial<PlanContext> = {}): PlanContext => ({
  date: DEMO_TODAY, hour: 7, run: null, tomorrowRun: null, gym: null, tomorrowGym: null, recoveryWeek: false, ...x,
});
const CONTEXTS: Record<string, PlanContext> = {
  quality: ctx({ run: { title: "800m Repeats", kind: "intervals", km: 11.2, easyPaceLimit: null, done: false }, gym: { title: "Strength B", done: false }, tomorrowRun: { title: "12km Easy Run", kind: "easy" } }),
  long: ctx({ run: { title: "23km Block Long Run", kind: "long", km: 23, easyPaceLimit: null, done: false } }),
  easy: ctx({ run: { title: "12km Easy Run", kind: "easy", km: 12, easyPaceLimit: "4:55", done: false } }),
  done: ctx({ hour: 20, run: { title: "12km Easy Run", kind: "easy", km: 12, easyPaceLimit: "4:55", done: true }, tomorrowRun: { title: "800m Repeats", kind: "intervals" } }),
  rest: ctx(),
  niggle: ctx({ run: { title: "800m Repeats", kind: "intervals", km: 11.2, easyPaceLimit: null, done: false },
    lastRun: { title: "12km Easy Run", kind: "easy", legs: "heavy", niggle: "yes", where: "left ankle", changesGait: true } }),
};

const BANNED = /\b(nuts?|peanuts?|almonds?|cashews?|pistachios?|hazelnuts?|walnuts?|pecans?)\b|NaN|undefined|null|Infinity/i;

describe("every template renders cleanly with fixture data", () => {
  const out: Record<string, string> = {};
  for (const t of TEMPLATES) {
    for (const [name, c] of Object.entries(CONTEXTS)) {
      for (const [mName, m] of [["base", base], ["rough", rough]] as const) {
        for (let v = 0; v < t.variants.length; v++) {
          const s = t.slots(m, c);
          if (s === null) continue;
          out[`${t.id} | ${name} | ${mName} | v${v}`] = t.variants[v](s).replace(/\s+/g, " ").trim();
        }
      }
    }
  }
  it("covers every template at least once", () => {
    for (const t of TEMPLATES) expect(Object.keys(out).some((k) => k.startsWith(`${t.id} |`)), t.id).toBe(true);
  });
  it("keeps every message to 40 words, with no empty slots and no nuts", () => {
    for (const [k, text] of Object.entries(out)) {
      expect(words(text), `${k}: ${text}`).toBeLessThanOrEqual(40);
      expect(text, k).not.toMatch(BANNED);
    }
  });
  it("matches the snapshot", () => {
    expect(out).toMatchSnapshot();
  });
});

describe("readiness rules (C9)", () => {
  it("heavy legs on an easy run offers the easy swap for today's 800s", () => {
    const fs = findings(base, { ...CONTEXTS.niggle, lastRun: { ...CONTEXTS.niggle.lastRun!, changesGait: false, niggle: "none" } });
    expect(fs.map((x) => x.id)).toContain("heavy-legs");
    expect(fs.find((x) => x.id === "swap-quality")?.action).toEqual({ kind: "swap-run", from: "800m Repeats", to: "11 km easy" });
  });
  it("a niggle that changes gait is a stop: physio via Bupa", () => {
    const fs = findings(base, CONTEXTS.niggle);
    expect(fs[0]).toMatchObject({ id: "pain-gait", severity: "stop", action: { kind: "see-professional", who: "a physio via Bupa" } });
  });
  it("resting HR 5 over baseline this morning is a watch, and swaps the quality run", () => {
    const m = { ...base, rhr: { ...base.rhr, daysOff: 1, today: (base.rhr.baseline ?? 45) + 6 } };
    const fs = findings(m, CONTEXTS.quality);
    expect(fs.map((x) => x.id)).toEqual(expect.arrayContaining(["rhr-up", "swap-quality"]));
  });
});

describe("rules", () => {
  it("a good week gives no warnings", () => {
    expect(findings(base, CONTEXTS.quality).filter((f) => f.severity === "warning")).toEqual([]);
  });
  it("sleep under the 7.5 h target raises the sleep finding with tonight's bedtime", () => {
    const f = said(base, CONTEXTS.easy).find((x) => x.id === "sleep-below-target");
    expect(f?.text).toMatch(/22:40/); // 06:30 wake - 7.5 h - 20 min
  });
  it("HRV, resting HR or two short nights back off strength and offer an easy swap for the quality run", () => {
    const fs = findings(rough, CONTEXTS.quality);
    expect(fs.map((f) => f.id)).toEqual(expect.arrayContaining(["hrv-low-3d", "rhr-high-3d", "sleep-short-2n", "swap-quality"]));
    expect(fs.find((f) => f.id === "swap-quality")?.action).toEqual({ kind: "swap-run", from: "800m Repeats", to: "11 km easy" });
    expect(headline(rough, CONTEXTS.quality).tone).toBe("easy");
  });
  it("a recovery week has no targets", () => {
    expect(findings(rough, { ...CONTEXTS.quality, recoveryWeek: true })).toEqual([]);
    expect(headline(rough, { ...CONTEXTS.rest, recoveryWeek: true }).template).toBe("headline.recovery-week");
  });
  it("the headline follows the plan", () => {
    expect(headline(base, CONTEXTS.quality).template).toBe("headline.key");
    expect(headline(base, CONTEXTS.long).template).toBe("headline.long");
    expect(headline(base, CONTEXTS.done).template).toBe("headline.done");
    expect(headline(base, CONTEXTS.rest).template).toBe("headline.rest");
  });
  it("rotates wording by day but is stable within a day", () => {
    const t = TEMPLATES.find((x) => x.id === "headline.key")!;
    const days = Array.from({ length: 6 }, (_, i) => render(t, base, { ...CONTEXTS.quality, date: addDays(DEMO_TODAY, i) }));
    expect(new Set(days).size).toBeGreaterThan(1);
    expect(render(t, base, CONTEXTS.quality)).toBe(render(t, base, CONTEXTS.quality));
  });
  it("the fitness message's numbers agree with each other", () => {
    const t = TEMPLATES.find((x) => x.id === "fitness.gap")!;
    const text = render(t, base, CONTEXTS.rest)!;
    const [today, need, gap] = [...text.matchAll(/\d+\.\d/g)].map((x) => Number(x[0]));
    expect(Math.round((need - today) * 10) / 10).toBe(gap);
  });
});
