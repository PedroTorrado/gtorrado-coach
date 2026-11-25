import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { parseSession, planWeek, progress, suggestFeel, todayWorkout } from "./strength-plan";

const LOWER = "🏋️ Lower\n\n• Warm Up: 4min26s\n• Pogo Hops: 15, 15, 15\n• Dumbbell Step Up: 24×16, 24×18, 24×20\n• Squat (Barbell): 20×20, 60×10, 80×5\n• Copenhagen Plank: 1min5s, 1min5s\n\n— synced by hevy2garmin";
const MON = "2026-11-23";
const week = (modes: Record<number, "gym" | "home">, runs: Record<number, { title: string; kind: string }> = {}, done: Record<string, string> = {}, today = MON) =>
  planWeek({
    start: MON, today, done,
    modes: Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addDays(MON, i), modes[i] ?? "off"])),
    runs: Object.fromEntries(Object.entries(runs).map(([i, r]) => [addDays(MON, Number(i)), r])),
  });

describe("parseSession", () => {
  it("reads weighted, rep-only and short formats and skips the warm-up", () => {
    const ex = parseSession(LOWER);
    expect(ex.map((e) => e.name)).toEqual(["Pogo Hops", "Dumbbell Step Up", "Squat (Barbell)", "Copenhagen Plank"]);
    expect(ex[2]).toMatchObject({ topKg: 80, topReps: 5 });
    expect(ex[0].reps).toEqual([15, 15, 15]);
    expect(parseSession("• Bench Press (Barbell): 4 sets · 80.0kg × 10")[0]).toMatchObject({ topKg: 80, topReps: 10 });
  });
});

describe("progress", () => {
  it("adds weight after a strong top set, adds a rep otherwise, and keeps it easy when light", () => {
    const [, step, squat] = parseSession(LOWER);
    expect(progress(step, false).target).toBe("Top set 26 kg × 5-6");
    expect(progress(squat, false).target).toBe("Top set 80 kg × 6");
    expect(progress(squat, true).target).toMatch(/^2 sets at 80 kg/);
    expect(progress(parseSession(LOWER)[0], true).target).toBe("Skip today");
  });
});

describe("planWeek", () => {
  it("two gym days: legs away from the day before the long run", () => {
    const d = week({ 1: "gym", 4: "gym" }, { 5: { title: "Long run 26 km", kind: "long" } });
    expect(d[1].session).toBe("lower");
    expect(d[4].session).toBe("upper");
  });
  it("one gym day is a full-body session; three days get lower, upper and full", () => {
    expect(week({ 2: "gym" })[2].session).toBe("full");
    expect(week({ 0: "gym", 2: "gym", 4: "gym" }).map((d) => d.session).filter(Boolean).sort()).toEqual(["full", "lower", "upper"]);
  });
  it("home days get home sessions, and a done session counts", () => {
    const d = week({ 1: "home", 3: "home" });
    expect([d[1].session, d[3].session]).toEqual(["home-legs", "home-upper"]);
    const e = week({ 0: "gym", 3: "gym" }, {}, { [MON]: "Lower" }, addDays(MON, 2));
    expect(e[0].done).toBe("Lower");
    expect(e[3].session).toBe("upper");
  });
  it("flags legs the day before a quality run as light", () => {
    const d = week({ 1: "gym" }, { 2: { title: "Intervals", kind: "intervals" } });
    expect(d[1]).toMatchObject({ session: "full", light: true });
  });
});

describe("todayWorkout", () => {
  it("builds from the last same session and goes light after a short night", () => {
    const d = week({ 0: "gym", 3: "gym" })[0];
    const w = todayWorkout(d, [{ id: 1, name: "Lower", start_local: "2026-11-18 19:00", description: LOWER, duration_min: 48 }], { sleepH: 5.4, hrvStatus: null, readiness: null, bodyBattery: null })!;
    expect(w.day.title).toBe("Lower");
    expect(w.day.light).toBe(true);
    expect(w.feel).toEqual({ feel: "tired", reason: "Suggested from your watch: 5.4 h sleep." });
    expect(w.exercises.find((e) => e.name.startsWith("Squat"))!.lightTarget).toMatch(/^2 sets/);
  });
});

describe("planWeek swaps", () => {
  it("a full-body session the day before the long run becomes upper", () => {
    const d = week({ 0: "gym", 2: "gym", 4: "gym" }, { 5: { title: "Long run", kind: "long" } }, { [MON]: "Upper + Core" }, addDays(MON, 2));
    expect([d[2].session, d[4].session]).toEqual(["lower", "upper"]);
  });
});

describe("planWeek rationale and weeks", () => {
  it("sessions done last week don't count against next week", () => {
    const next = addDays(MON, 7);
    const d = planWeek({
      start: next, today: MON, done: { [MON]: "Lower", [addDays(MON, 1)]: "Upper + Core" },
      modes: Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addDays(next, i), i === 0 || i === 2 ? "gym" : "off"])),
      runs: { [next]: { title: "Over and Unders", kind: "threshold" } },
    });
    expect([d[0].session, d[2].session]).toEqual(["lower", "upper"]);
    expect(d[0].why).toMatch(/Legs go on your gym day furthest from a hard run/);
    expect(d.every((x) => !/Bonus/.test(x.why ?? ""))).toBe(true);
  });
  it("explains an upper day before the long run and a bonus day", () => {
    const d = week({ 1: "gym", 4: "gym", 6: "gym" }, { 5: { title: "Long Run 23km", kind: "long" } }, { [MON]: "Lower" }, addDays(MON, 1));
    expect(d[4]).toMatchObject({ session: "upper" });
    expect(d[4].why).toMatch(/Long Run 23km/);
  });
});

describe("suggestFeel", () => {
  it("suggests from Garmin data and says why", () => {
    expect(suggestFeel({ sleepH: 7.6, hrvStatus: "BALANCED", readiness: 78, bodyBattery: 80 })?.feel).toBe("fresh");
    expect(suggestFeel({ sleepH: 6.5, hrvStatus: "BALANCED", readiness: 55, bodyBattery: 50 })?.feel).toBe("ok");
    expect(suggestFeel({ sleepH: 6.8, hrvStatus: "LOW", readiness: 30, bodyBattery: null })).toEqual({ feel: "tired", reason: "Suggested from your watch: HRV low, readiness 30." });
    expect(suggestFeel({ sleepH: null, hrvStatus: null, readiness: null, bodyBattery: null })).toBeNull();
  });
});
