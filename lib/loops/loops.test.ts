import { describe, expect, it } from "vitest";
import { dayTiming, reached } from "./timing";
import { backToTraining, isRecoveryWeek, recoveryState } from "./recovery-week";

describe("daily timing", () => {
  const wake = { weekdayMin: 6 * 60, weekendMin: 7 * 60 + 30 };
  it("bedtime = tomorrow's wake − 7.5 h − 20 min; wind-down 45 min before", () => {
    const t = dayTiming({ date: "2026-12-01", wake, sleepH: 7.5, fallAsleepMin: 20, runToday: true });
    expect(t.bedtimeMin).toBe(22 * 60 + 10);
    expect(t.windDownMin).toBe(21 * 60 + 25);
    expect(t.briefingMin).toBe(360);
  });
  it("rest days: briefing 30 min after wake; Friday night uses the weekend wake", () => {
    const t = dayTiming({ date: "2026-12-04", wake, sleepH: 7.5, fallAsleepMin: 20, runToday: false });
    expect(t.briefingMin).toBe(390);
    expect(t.tomorrowWakeMin).toBe(450);
  });
  it("an early departure moves tomorrow's wake and the bedtime", () => {
    const t = dayTiming({ date: "2026-12-01", wake, sleepH: 7.5, fallAsleepMin: 20, runToday: true, departTomorrowMin: 6 * 60 + 30 });
    expect(t.tomorrowWakeMin).toBe(5 * 60 + 15);
    expect(t.note).toMatch(/06:30 departure/);
  });
  it("GT's overrides win", () => {
    expect(dayTiming({ date: "2026-12-01", wake, sleepH: 7.5, fallAsleepMin: 20, runToday: true, overrides: { bedtime: 22 * 60 + 30 } }).bedtimeMin).toBe(1350);
  });
  it("a bedtime after midnight counts as tonight", () => {
    expect(reached(23 * 60, 15)).toBe(false);
    expect(reached(30, 15)).toBe(true);
  });
});

describe("recovery weeks", () => {
  it("week 10 (28 Dec - 3 Jan) is a recovery week; a tagged week too", () => {
    expect(isRecoveryWeek("2026-12-30")).toBe(true);
    expect(isRecoveryWeek("2027-01-04")).toBe(false);
    expect(isRecoveryWeek("2026-12-09", ["2026-12-07"])).toBe(true);
  });
  it("the last day shows back to training", () => {
    expect(recoveryState("2027-01-03", [], [])).toEqual({ kind: "recovery-week", lastDay: true, until: "2027-01-03" });
    expect(backToTraining([{ date: "2027-01-04", title: "8km Easy" }], []).lines[0]).toBe("Mon: 8km Easy");
  });
  it("São Silvestre (26 Dec) gives 2 days of race recovery before the ski week", () => {
    const races = [{ name: "São Silvestre", date: "2026-12-26" }];
    expect(recoveryState("2026-12-27", [], races)).toEqual({ kind: "post-race", race: "São Silvestre", day: 1 });
    expect(recoveryState("2026-12-28", [], races).kind).toBe("recovery-week");
  });
});

import { adherence, dueChecks, mealWindows, DEFAULT_WINDOWS, type PlannedMeal } from "./meal-checks";
import { openQuestions, sessionLoad, shoeStatus, suggestShoe, SHOES, EMPTY_RUN_CHECKIN } from "./run-checkin";
import { bodyTrend, carbProposal, weeklyPct } from "./body";

describe("meal checks (N1)", () => {
  const planned: PlannedMeal[] = [
    { slot: "breakfast", title: "Kefir pot, blueberries, honey", carbsG: 90, proteinG: 35, menuItemId: 1 },
    { slot: "lunch", title: "Farmer J chicken bowl", carbsG: 110, proteinG: 40, menuItemId: 2 },
    { slot: "snack", title: "Skyr and a banana", carbsG: 40, proteinG: 20, menuItemId: 3 },
    { slot: "dinner", title: "Chicken, sweet potato, dhal", carbsG: 140, proteinG: 50, menuItemId: 4 },
  ];
  it("asks ~30 min after the meal window, one check at a time", () => {
    const r = dueChecks({ nowMin: 13 * 60 + 40, mode: "each-meal", windows: DEFAULT_WINDOWS, planned, answered: [] });
    expect(r.checks.map((c) => c.slot)).toEqual(["lunch"]);
    expect(r.checks[0].question).toBe("Lunch: Farmer J chicken bowl as planned?");
  });
  it("unanswered checks roll into the evening recap", () => {
    const r = dueChecks({ nowMin: 22 * 60, mode: "each-meal", windows: DEFAULT_WINDOWS, planned, answered: ["breakfast"] });
    expect(r.recap).toBe(true);
    expect(r.checks.map((c) => c.slot)).toEqual(["lunch", "snack", "dinner"]);
  });
  it("recap mode: nothing during the day", () => {
    expect(dueChecks({ nowMin: 14 * 60, mode: "recap", windows: DEFAULT_WINDOWS, planned, answered: [] }).checks).toEqual([]);
  });
  it("windows are learned from answer times", () => {
    const w = mealWindows(Array.from({ length: 6 }, () => ({ slot: "lunch" as const, atMin: 14 * 60 })));
    expect(w.lunch).toBe(13 * 60 + 30);
    expect(w.dinner).toBe(DEFAULT_WINDOWS.dinner);
  });
  it("adherence: meals as planned and protein servings", () => {
    const a = adherence([{ slot: "breakfast", status: "as-planned", proteinG: 35 }, { slot: "lunch", status: "swapped", proteinG: 30 }, { slot: "snack", status: "skipped", proteinG: null }]);
    expect(a).toMatchObject({ asPlanned: 1, answered: 3, proteinHits: 2, pct: 33 });
  });
});

describe("run check-in and shoes (C6)", () => {
  it("gut is asked only after fuelling", () => {
    expect(openQuestions({ ...EMPTY_RUN_CHECKIN, rpe: 4, legs: "ok", fuel: "none", shoe: "Novablast 6", backpack: true, niggle: "none" })).toEqual([]);
    expect(openQuestions({ ...EMPTY_RUN_CHECKIN, rpe: 4, legs: "ok", fuel: "gel", shoe: "Novablast 6", backpack: false, niggle: "none" })).toEqual(["gut"]);
  });
  it("session load = RPE × minutes", () => expect(sessionLoad(7, 60)).toBe(420));
  it("warns near retirement, and flags the race shoe unused at race pace 4 weeks out", () => {
    const s = shoeStatus(SHOES, [{ shoe: "Novablast 6", km: 680, date: "2027-03-01", racePace: false }], "2027-03-30", "2027-04-25");
    expect(s.find((x) => x.shoe.name === "Novablast 6")!.state).toBe("near");
    expect(s.find((x) => x.shoe.name === "Adios Pro 4")!.note).toMatch(/hasn't been used at race pace yet, with 4 weeks/);
  });
  it("no shoe on consecutive days", () => {
    expect(suggestShoe("easy", "Novablast 6")).toBe("Endorphin Azura");
    expect(suggestShoe("intervals", null)).toBe("Endorphin Speed 5");
  });
});

describe("weight loop (N2)", () => {
  const e = (date: string, kg: number, muscleKg: number | null = null) => ({ date, weightKg: kg, muscleKg, fatPct: null, source: "gym" });
  it("7-day average and 14-day trend; up 0.6 kg with no muscle gain proposes trimming easy/rest carbs", () => {
    const t = bodyTrend([e("2026-11-14", 74.8), e("2026-11-16", 75.0), e("2026-11-28", 75.5), e("2026-11-30", 75.7)], "2026-12-01");
    expect(t).toMatchObject({ avg7: 75.6, trend14: 0.7, arrow: "up", stale: false });
    expect(carbProposal(t, weeklyPct(t), 0)).toMatchObject({ key: "carbs-down", dayTypes: ["easy", "rest"] });
  });
  it("falling > 0.5%/week proposes carbs back", () => {
    const t = bodyTrend([e("2026-11-14", 76.0), e("2026-11-30", 75.0)], "2026-12-01");
    expect(carbProposal(t, weeklyPct(t), 0)?.key).toBe("carbs-up");
  });
  it("stale after 14 days", () => expect(bodyTrend([e("2026-11-01", 75)], "2026-12-01")).toMatchObject({ stale: true, daysSince: 30 }));
});
