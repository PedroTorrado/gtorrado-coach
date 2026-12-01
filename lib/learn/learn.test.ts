import { describe, expect, it } from "vitest";
import { BLOCKS, LESSONS, render, type LessonSlots } from "./lessons";
import { lessonToday, recallDue, status, type LearnInput } from "./trigger";

const S: LessonSlots = { easyCeil: 150, lthr: 177, mpPace: "4:01", goal: "sub-2:50", gutTarget: 60, caffeineMg: 225, sleepH: 7.5, weightKg: 75.3, carbLoad: "600-750" };
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
// "nut-free" is a safety label; anything else naming nuts would be a suggestion.
const NUTS = /\b(peanuts?|almonds?|cashews?|pistachios?|hazelnuts?|walnuts?|pecans?|nut butter|nuts)\b/i;

const base: LearnInput = { date: "2026-12-05", hour: 7, planWeek: 6, todayRun: null, tomorrowRunKind: null, recoveryWeek: false, raceInDays: null, progress: [] };

describe("lesson content", () => {
  it.each(LESSONS.map((l) => [l.id, l]))("%s: ≤120 words filled, every slot filled, a valid recall", (_, l) => {
    const r = render(l, S);
    expect(words([r.title, ...r.body].join(" "))).toBeLessThanOrEqual(120);
    expect([...r.body, r.recall.q, ...r.recall.options].join(" ")).not.toMatch(/\?\b|\{|\}|undefined|NaN/);
    expect(r.body.join(" ")).not.toMatch(NUTS);
    expect(r.recall.answer).toBeGreaterThanOrEqual(0);
    expect(r.recall.answer).toBeLessThan(r.recall.options.length);
    expect(new Set(r.recall.options).size).toBe(r.recall.options.length);
  });
  it("covers every seeded block", () => {
    for (const b of BLOCKS) expect(LESSONS.some((l) => l.weeks[0] >= b.weeks[0] - 1 && l.weeks[1] <= b.weeks[1] + 1 || l.trigger === "recovery_week")).toBe(true);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  });
});

describe("one lesson a day, at its trigger", () => {
  it("nothing without a trigger", () => {
    expect(lessonToday(base)).toBeNull();
  });
  it("before a long run: the gut-training lesson in week 8", () => {
    expect(lessonToday({ ...base, planWeek: 8, todayRun: { kind: "long", done: false } })?.id).toBe("gut-why");
  });
  it("after an easy run in week 6: an easy-running lesson", () => {
    expect(lessonToday({ ...base, todayRun: { kind: "easy", done: true } })?.topic).toBe("Easy running");
  });
  it("the evening before intervals", () => {
    expect(lessonToday({ ...base, hour: 19, tomorrowRunKind: "intervals" })?.trigger).toBe("night_before:quality");
    expect(lessonToday({ ...base, hour: 9, tomorrowRunKind: "intervals" })).toBeNull();
  });
  it("keeps today's lesson for the rest of the day", () => {
    const progress = [{ lessonId: "easy-drift", shownOn: base.date, answeredOn: null, correct: null }];
    expect(lessonToday({ ...base, progress, todayRun: { kind: "easy", done: true } })?.id).toBe("easy-drift");
  });
  it("asks the recall the next morning, and holds new lessons until it's answered", () => {
    const progress = [{ lessonId: "easy-why", shownOn: "2026-12-04", answeredOn: null, correct: null }];
    const x = { ...base, progress, todayRun: { kind: "easy", done: true } };
    expect(recallDue(x)?.id).toBe("easy-why");
    expect(lessonToday(x)).toBeNull();
    expect(recallDue({ ...x, hour: 3 })).toBeNull();
  });
  it("doesn't repeat a learned lesson, but brings back a wrong recall", () => {
    const learned = [{ lessonId: "easy-why", shownOn: "2026-12-01", answeredOn: "2026-12-02", correct: true }, { lessonId: "easy-backpack", shownOn: "2026-12-02", answeredOn: "2026-12-03", correct: true }];
    expect(lessonToday({ ...base, progress: learned, todayRun: { kind: "easy", done: true } })).toBeNull();
    const wrong = [learned[0], { ...learned[1], correct: false }];
    expect(lessonToday({ ...base, progress: wrong, todayRun: { kind: "easy", done: true } })?.id).toBe("easy-backpack");
    expect(status("easy-backpack", wrong)).toBe("review");
  });
  it("recovery weeks get the recovery lesson", () => {
    expect(lessonToday({ ...base, planWeek: 10, recoveryWeek: true })?.id).toBe("recovery-week");
  });
});
