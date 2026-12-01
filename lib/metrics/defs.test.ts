import { describe, expect, it } from "vitest";
import { addDays } from "../dates";
import type { DaySummary } from "../garmin";
import { raceTime } from "../predict";
import { DEFAULT_TARGETS } from "../targets";
import { DEMO_TODAY, demoDays, demoPrediction, demoRuns } from "../demo/fixtures";
import { fitnessMetrics, hrvMetrics, kmMetrics, requiredVdot, rhrMetrics, sleepMetrics, vo2Metrics, weightMetrics, zoneMetrics } from "./defs";
import { computeMetrics } from ".";

const day = (date: string, x: Partial<DaySummary>): DaySummary => ({ date, ...x });
const series = (today: string, vals: (number | null)[], put: (v: number) => Partial<DaySummary>) =>
  vals.map((v, i) => day(addDays(today, i - vals.length + 1), v === null ? {} : put(v)));

describe("sleep", () => {
  const today = "2026-12-01";
  it("averages the last 7 nights and counts nights at the target from the same nights", () => {
    const days = series(today, [5, 5, 5, 8, 7.5, 7.4, 7.6, 6, 7, 7.5], (h) => ({ sleep: { total_h: h } }));
    const s = sleepMetrics(days, today, 7.5);
    // last 7: 8, 7.5, 7.4, 7.6, 6, 7, 7.5
    expect(s.avg7H).toBe(7.3);
    expect(s.nightsAtTarget).toBe(4);
    expect(s.nights).toBe(7);
    expect(s.lastNightH).toBe(7.5);
    expect(s.targetH).toBe(7.5);
  });
  it("can never say '7.0 h average' next to '0 nights at target' when the target is 7", () => {
    const days = series(today, [7, 7, 7, 7, 7, 7, 7], (h) => ({ sleep: { total_h: h } }));
    const s = sleepMetrics(days, today, 7);
    expect(s.avg7H).toBe(7);
    expect(s.nightsAtTarget).toBe(7);
  });
  it("counts consecutive short nights ending last night", () => {
    const days = series(today, [7, 5.5, 5.8], (h) => ({ sleep: { total_h: h } }));
    expect(sleepMetrics(days, today, 7.5).shortRun).toBe(2);
  });
  it("skips missing nights instead of counting them as zero", () => {
    const days = series(today, [7, null, 8], (h) => ({ sleep: { total_h: h } }));
    expect(sleepMetrics(days, today, 7.5)).toMatchObject({ avg7H: 7.5, nights: 2 });
  });
});

describe("HRV and resting HR baselines", () => {
  const today = "2026-12-01";
  it("uses the 60 days before the last 7 as the baseline, and half an SD as the smallest worthwhile change", () => {
    const base = Array.from({ length: 60 }, (_, i) => (i % 2 ? 54 : 50)); // mean 52, sd ~2
    const days = series(today, [...base, 52, 52, 52, 52, 44, 44, 44], (v) => ({ hrv: { last_night_avg_ms: v } }));
    const h = hrvMetrics(days, today);
    expect(h.baseline).toBe(52);
    expect(h.swc).toBe(1);
    expect(h.daysOff).toBe(3);
    expect(h.trend).toBe("down");
  });
  it("flags resting HR 5+ above baseline", () => {
    const days = series(today, [...Array(60).fill(55), 55, 55, 61, 60], (v) => ({ daily: { resting_hr: v } }));
    expect(rhrMetrics(days, today).daysOff).toBe(2);
  });
  it("needs two weeks of history for a baseline", () => {
    const days = series(today, [50, 50, 50], (v) => ({ hrv: { last_night_avg_ms: v } }));
    expect(hrvMetrics(days, today)).toMatchObject({ baseline: null, daysOff: 0, trend: "flat" });
  });
});

describe("VO2 max", () => {
  it("shows Garmin's raw latest value with the change over 28 days", () => {
    const v = vo2Metrics(demoDays(), DEMO_TODAY);
    expect(v.value).toBe(56);
    expect(v.change28).toBe(-1); // 57 four weeks ago
    expect(v.trend).toBe("down");
    expect(v.best8w).toBe(57.6); // 8 weeks back reaches the 57.6 readings
  });
});

describe("fitness against the three tiers", () => {
  const f = fitnessMetrics(demoPrediction(), DEFAULT_TARGETS.marathon);
  it("gaps are exactly required minus today, from the same rounded figures", () => {
    for (const t of f.tiers) {
      expect(t.gapToday).toBeCloseTo(t.required - f.today, 5);
      expect(t.gapRaceDay).toBeCloseTo(t.required - f.raceDay, 5);
    }
  });
  it("needs more fitness for faster tiers", () => {
    const [must, goal, stretch] = f.tiers;
    expect(must.required).toBeLessThan(goal.required);
    expect(goal.required).toBeLessThan(stretch.required);
  });
  it("the required VDOT runs the tier time with that endurance cost", () => {
    const need = requiredVdot(10200, 0.03);
    expect(raceTime(need) * 1.03).toBeLessThanOrEqual(10200 + 1);
    expect(raceTime(need - 0.05) * 1.03).toBeGreaterThan(10200);
  });
  it("tier states follow the forecast range", () => {
    // forecast 2:52-3:00: sub-3:00 on track, 2:50 a stretch
    expect(f.tiers.map((t) => t.state)).toEqual(["on-track", "stretch", "stretch"]);
    expect(f.tiers[1].minutesToFind).toBe(6);
  });
});

describe("weekly km and time in zone", () => {
  it("counts Monday to Sunday, separately from the last 7 days", () => {
    const k = kmMetrics(demoRuns(), DEMO_TODAY, "2026-11-30");
    expect(k.thisWeek).toBe(24);
    expect(k.lastWeek).toBe(68.9);
    expect(k.last7Days).toBe(24 + 11 + 13.4 + 23);
  });
  it("splits run time into easy, moderate and hard, and counts backpack runs as easy", () => {
    const z = zoneMetrics(demoRuns(), "2026-11-30", "2026-12-06");
    expect(z).toMatchObject({ easyMin: 74, moderateMin: 36, hardMin: 20 });
    const bag = zoneMetrics(demoRuns().map((a) => (a.id === 107 ? { ...a, backpack: true } : a)), "2026-11-30", "2026-12-06");
    expect(bag.moderateMin).toBe(12);
  });
});

describe("weight", () => {
  it("uses a 7-day average and a 14-day trend, never a single weigh-in", () => {
    const w = weightMetrics([
      { date: "2026-11-19", kg: 75, source: "gym" }, { date: "2026-11-21", kg: 75.4, source: "gym" },
      { date: "2026-11-26", kg: 75.8, source: "gym" }, { date: "2026-11-30", kg: 76.2, source: "gym" },
    ], "2026-12-01", 75.3);
    expect(w.avg7).toBe(76);
    expect(w.trend14).toBe(0.8);
    expect(w.trend).toBe("up");
    expect(w.forTargets).toBe(76);
    expect(w.stale).toBe(false);
  });
  it("is stale after 14 days and falls back to the last entry", () => {
    const w = weightMetrics([{ date: "2026-08-09", kg: 75.3, source: "inbody" }], "2026-12-01", 70);
    expect(w).toMatchObject({ stale: true, daysSince: 114, forTargets: 75.3, avg7: null });
  });
});

describe("computeMetrics", () => {
  it("builds every metric from one input and reads the targets from settings", () => {
    const m = computeMetrics({ date: DEMO_TODAY, targets: { ...DEFAULT_TARGETS, sleepH: 7 }, days: demoDays(), acts: demoRuns(), weights: [], prediction: demoPrediction() });
    expect(m.sleep.targetH).toBe(7);
    expect(m.weekStart).toBe("2026-11-30");
    expect(m.fitness?.today).toBe(55.7);
    expect(m.forecast?.mid).toBe(10560);
    expect(m.weight.stale).toBe(true);
  });
});
