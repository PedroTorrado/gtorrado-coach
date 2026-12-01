import { describe, expect, it } from "vitest";
import { executionLesson } from "./coach/rules/execution";
import { fuelPlan, gutTarget, productScores } from "./food/gut-plan";
import { fluidPlan, londonPlan, sweatRate } from "./food/sweat";
import { answerFlags, autoFlags, easyPaceChange, redsDue, redsVerdict } from "./food/reds";
import { alcoholEffect, caffeine } from "./food/drinks";
import { bloodsCard, DEFAULT_BLOODS, dinnerCarbs, nitrateLine, supplementsFor } from "./food/season-food";
import { forecastSeries, missingWeekEnds } from "./forecast-series";
import { storyTime, weeklyStory } from "./story";
import { addDays } from "./dates";
import { deficitAllowed } from "./learn/season";

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe("C7 execution lesson", () => {
  const base = { easyCeil: 150 };
  it("intervals: even reps", () => {
    const l = executionLesson({ ...base, kind: "intervals", reps: [{ paces: [215, 214, 216, 213], target: 215 }] });
    expect(l[0]).toMatch(/within 3 s\/km/);
  });
  it("intervals: a fade names first vs last", () => {
    expect(executionLesson({ ...base, kind: "intervals", reps: [{ paces: [208, 212, 216, 222], target: 215 }] })[0]).toMatch(/Last rep 14 s\/km slower than the first/);
  });
  it("long run: drift over 5% flagged, and fuel against the week's target", () => {
    const l = executionLesson({ ...base, kind: "long", decoupling: 6.4, minutes: 130, fuelG: 80, gutTarget: 60 });
    expect(l[0]).toMatch(/6.4% \(over 5%\)/);
    expect(l[1]).toMatch(/37 g\/h against 60/);
  });
  it("easy run: pace cap, and pace/RPE on a backpack commute", () => {
    expect(executionLesson({ ...base, kind: "easy", avgPace: 320, easyCap: 330 })[0]).toMatch(/10 s quicker than the 5:30 limit/);
    expect(executionLesson({ ...base, kind: "easy", backpack: true, rpe: 6, avgHr: 158 })[0]).toMatch(/RPE 6 with the bag/);
  });
  it("every line is ≤ 20 words and never about sleep or the forecast", () => {
    const all = [
      ...executionLesson({ ...base, kind: "intervals", reps: [{ paces: [200, 230], target: 215 }] }),
      ...executionLesson({ ...base, kind: "intervals", reps: [{ paces: [230, 200], target: 215 }] }),
      ...executionLesson({ ...base, kind: "intervals", reps: [] }),
      ...executionLesson({ ...base, kind: "long", decoupling: 3, minutes: 100, gutTarget: 60 }),
      ...executionLesson({ ...base, kind: "long", decoupling: 3, minutes: 100, fuelG: 120, gut: 5, gutTarget: 60 }),
      ...executionLesson({ ...base, kind: "easy", avgPace: 340, easyCap: 330, avgHr: 155 }),
      ...executionLesson({ ...base, kind: "easy", avgPace: 340, easyCap: 330, avgHr: 140 }),
      ...executionLesson({ ...base, kind: "easy", backpack: true }),
      ...executionLesson({ ...base, kind: "easy", avgHr: 152 }),
    ];
    for (const l of all) { expect(words(l)).toBeLessThanOrEqual(20); expect(l).not.toMatch(/sleep|forecast|2:50/i); }
  });
});

describe("N6 gut training", () => {
  it("builds 40 → 60 → 80 → 90 g/h", () => {
    expect([3, 7, 12, 20].map(gutTarget)).toEqual([40, 60, 80, 90]);
  });
  it("plans gels for a 2 h 10 min run, none under 90 min", () => {
    const p = fuelPlan(130, 7)!;
    expect(p.gph).toBe(60);
    expect(p.count).toBe(3);
    expect(p.times[0]).toBe(20);
    expect(fuelPlan(80, 7)).toBeNull();
  });
  it("ranks products by average gut score", () => {
    const t = productScores([{ product: "beta-fuel", gut: 8, date: "2026-11-21" }, { product: "beta-fuel", gut: 9, date: "2026-11-28" }, { product: "pf30", gut: 5, date: "2026-12-12" }, { product: null, gut: 7, date: "2026-12-01" }]);
    expect(t.map((x) => [x.key, x.avgGut, x.runs])).toEqual([["beta-fuel", 8.5, 2], ["pf30", 5, 1]]);
  });
});

describe("N5 sweat rate", () => {
  it("(before − after + fluid) / hours", () => {
    expect(sweatRate({ beforeKg: 75.0, afterKg: 74.0, fluidMl: 200, minutes: 60 })).toBe(1.2);
    expect(sweatRate({ beforeKg: 74, afterKg: 75, fluidMl: 0, minutes: 60 })).toBeNull();
  });
  it("only replaces what goes past 2% of body weight, and caps the flask advice at 25 km", () => {
    const p = fluidPlan(1.0, 75, 130, "Long run");
    expect(p.lossL).toBe(2.2);
    expect(p.drinkMlPerH).toBe(300);
    expect(p.carry).toMatch(/fountain/);
    expect(fluidPlan(0.5, 75, 60, "Easy").drinkMlPerH).toBe(0);
    expect(londonPlan(1.2, 75, 10200).lines.at(-1)).toMatch(/water stations/);
  });
});

describe("N4 under-fuelling check", () => {
  const ok = { hrvDelta: 0, hrvSwc: 3, rhrDelta: 0, easyPaceChange: 0, weightWeekPct: 0 };
  it("raises it only with two or more flags", () => {
    expect(redsVerdict({ energy: 2 }, ok).raise).toBe(false);
    const v = redsVerdict({ energy: 2 }, { ...ok, rhrDelta: 4 });
    expect(v.raise).toBe(true);
    expect(v.doctor).toMatch(/GP or a sports doctor/);
    expect(answerFlags({ energy: 1, mood: 2 })).toHaveLength(1);
  });
  it("automatic flags: RHR up, HRV down, easy pace stalling, weight falling", () => {
    expect(autoFlags({ hrvDelta: -8, hrvSwc: 3, rhrDelta: 3, easyPaceChange: 6, weightWeekPct: -0.7 })).toHaveLength(4);
  });
  it("monthly", () => {
    expect(redsDue(null, "2026-12-01")).toBe(true);
    expect(redsDue("2026-11-10", "2026-12-01")).toBe(false);
    expect(redsDue("2026-11-03", "2026-12-01")).toBe(true);
  });
  it("easy pace at the same HR, recent vs 8-12 weeks ago", () => {
    const r = (date: string, paceSec: number) => ({ date, km: 10, paceSec, hr: 140 });
    expect(easyPaceChange([r("2026-11-20", 350), r("2026-11-25", 352), r("2026-11-28", 348), r("2026-09-10", 340), r("2026-09-15", 342), r("2026-09-20", 338)], "2026-12-01")).toBe(10);
  });
});

describe("N8 drinks", () => {
  it("needs 4 weeks, then compares nights after 3+ drinks", () => {
    const logs = ["2026-11-06", "2026-11-13", "2026-11-20"].flatMap((d) => [1, 2, 3].map(() => ({ date: d, kind: "alcohol" as const })));
    const nights = Array.from({ length: 30 }, (_, i) => { const d = addDays("2026-11-02", i); const after = ["2026-11-07", "2026-11-14", "2026-11-21"].includes(d); return { date: d, hrv: after ? 50 : 60, sleepH: after ? 6.5 : 7.5 }; });
    expect(alcoholEffect(logs, nights, "2026-11-10", "2026-12-01", addDays)).toBeNull();
    const e = alcoholEffect(logs, nights, "2026-11-01", "2026-12-01", addDays)!;
    expect([e.hrv, e.sleepMin, e.nights]).toEqual([-10, -60, 3]);
  });
  it("caffeine: 3 mg/kg, none within 8 h of bed (and not after 14:00)", () => {
    expect(caffeine(75, 22 * 60 + 40)).toEqual({ mg: 225, cutoffMin: 14 * 60 });
    expect(caffeine(75, 21 * 60).cutoffMin).toBe(13 * 60);
  });
});

describe("N9, N10, N11", () => {
  it("vitamin D October to March only", () => {
    expect(supplementsFor("2026-12-01").map((s) => s.key)).toContain("vitamin-d");
    expect(supplementsFor("2027-06-01").map((s) => s.key)).not.toContain("vitamin-d");
  });
  it("bloods card from 7 days before until done", () => {
    expect(bloodsCard(DEFAULT_BLOODS, "2026-12-01")).toBeNull();
    expect(bloodsCard(DEFAULT_BLOODS, "2026-12-08")?.title).toMatch(/Bloods due Mon 14 Dec/);
    expect(bloodsCard(DEFAULT_BLOODS, "2026-12-16")?.overdue).toBe(true);
    expect(bloodsCard({ ...DEFAULT_BLOODS, done: "2026-12-14" }, "2026-12-16")).toBeNull();
  });
  it("nitrate: loading before Cascais and London, a shot on race morning, a test in weeks 12-13", () => {
    expect(nitrateLine({ raceInDays: 3, raceName: "Cascais", raceKm: 21.1, planWeek: 15, longRunToday: false })).toMatch(/Nitrate loading/);
    expect(nitrateLine({ raceInDays: 3, raceName: "São Silvestre", raceKm: 10, planWeek: 9, longRunToday: false })).toBeNull();
    expect(nitrateLine({ raceInDays: 0, raceName: "London", raceKm: 42.2, planWeek: 26, longRunToday: false })).toMatch(/2-3 h before the start/);
    expect(nitrateLine({ raceInDays: null, raceName: null, raceKm: null, planWeek: 12, longRunToday: true })).toMatch(/Gut test/);
  });
  it("carbs at dinner on a rest or easy day before a quality day", () => {
    expect(dinnerCarbs("rest", ["intervals"])).toBe(true);
    expect(dinnerCarbs("easy", ["easy"])).toBe(false);
    expect(dinnerCarbs("quality", ["tempo"])).toBe(false);
  });
  it("no deficit before London", () => {
    expect(deficitAllowed("2027-04-01")).toBe(false);
    expect(deficitAllowed("2027-05-20")).toBe(true);
  });
});

describe("C8 forecast series and the weekly story", () => {
  it("one point per plan week, the latest snapshot wins", () => {
    const s = forecastSeries([{ date: "2026-11-30", mid: 10500, fe: 10000 }, { date: "2026-12-01", mid: 10450, fe: 10000 }, { date: "2026-12-08", mid: 10400, fe: null }]);
    expect(s.map((p) => [p.week, p.mid])).toEqual([[6, 10450], [7, 10400]]);
  });
  it("lists past week ends with no snapshot", () => {
    expect(missingWeekEnds(["2026-11-29"], "2026-12-01", "2026-10-26")).toEqual(["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22"]);
  });
  it("story: sessions hit of planned, the fitness arrow and one line", () => {
    const s = weeklyStory({ weekStart: "2026-11-30", planWeek: 6, km: 78.4, plannedKm: 80, runsDone: 5, runsPlanned: 5, gymDone: 3, gymPlanned: 3, best: { title: "23km Long Run", km: 23.1, pace: "4:41" }, fitnessNow: 55.9, fitnessWeekAgo: 55.6 });
    expect(s.stats[1].value).toBe("8 / 8");
    expect(s.arrow).toBe("up");
    expect(s.line).toMatch(/Every session done/);
    expect(storyTime(0, 18)).toBe(true);
    expect(storyTime(0, 12)).toBe(false);
  });
});
