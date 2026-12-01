import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { parseSession, planWeek, progress, suggestFeel, todayWorkout } from "./strength-plan";
import { fitToTime, total } from "./workout-time";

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
    expect(d[1].session).toBe("a");
    expect(d[4].session).toBe("b");
  });
  it("one gym day is the all-in-one session; three days get lower, upper and full", () => {
    expect(week({ 2: "gym" })[2].session).toBe("one");
    expect(week({ 0: "gym", 2: "gym", 4: "gym" }).map((d) => d.session).filter(Boolean).sort()).toEqual(["full", "lower", "upper"]);
  });
  it("home days get home sessions, and a done session counts", () => {
    const d = week({ 1: "home", 3: "home" });
    expect([d[1].session, d[3].session]).toEqual(["home-legs", "home-upper"]);
    const e = week({ 0: "gym", 3: "gym" }, {}, { [MON]: "Lower" }, addDays(MON, 2));
    expect(e[0].done).toBe("Lower");
    expect(e[3].session).toBe("b");
  });
  it("flags legs the day before a quality run as light", () => {
    const d = week({ 1: "gym" }, { 2: { title: "Intervals", kind: "intervals" } });
    expect(d[1]).toMatchObject({ session: "one", light: true });
  });
});

describe("todayWorkout", () => {
  it("builds from the last same session and goes light after a short night", () => {
    const d = week({ 0: "gym", 3: "gym" })[0];
    const w = todayWorkout(d, [{ id: 1, name: "Lower", start_local: "2026-11-18 19:00", description: LOWER, duration_min: 48 }], { sleepH: 5.4, hrvStatus: null, readiness: null, bodyBattery: null })!;
    expect(w.day.title).toBe("Strength A: legs + push");
    expect(w.day.light).toBe(true);
    expect(w.feel).toEqual({ feel: "tired", reason: "Suggested from your watch: 5.4 h sleep." });
    expect(w.exercises.find((e) => /squat/i.test(e.name))!.lightTarget).toMatch(/^2 sets/);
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
    expect([d[0].session, d[2].session]).toEqual(["a", "b"]);
    expect(d[0].why).toMatch(/Strength A goes on your gym day furthest from a hard run/);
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

import { defaultSession, parsePlanItem, sessionItems } from "./strength-templates";

describe("strength templates", () => {
  const t = { lower: defaultSession("lower"), upper: defaultSession("upper"), full: defaultSession("full") };
  it("parses plan lines with sets, supersets and notes", () => {
    expect(parsePlanItem("3. Back squat 4x5 @ 80kg (last set RPE 8)")).toMatchObject({ name: "Back squat", note: "last set RPE 8" });
  });
  it("full body has its own exercises, not a mix of upper and lower", () => {
    const names = (k: Parameters<typeof sessionItems>[0]) => sessionItems(k, t).map((i) => i.name).filter((n) => !/warm/i.test(n));
    const full = names("full");
    expect(full.some((n) => names("lower").includes(n) || names("upper").includes(n))).toBe(false);
    expect(full.join()).toMatch(/Hip thrust/);
  });
  it("2x and 1x splits cover squat, hinge, push and pull", () => {
    const all = (k: "a" | "b" | "one") => sessionItems(k, t).map((i) => i.name).join();
    expect(all("a") + all("b")).toMatch(/squat[\s\S]*press[\s\S]*pulldown[\s\S]*Hip thrust[\s\S]*row/i);
    expect(all("one")).toMatch(/squat[\s\S]*Hip thrust[\s\S]*Bench/i);
  });
});

import { guideFor } from "./exercise-guide";
describe("exercise guide", () => {
  it("covers every exercise in the plan and the home sessions", () => {
    const t = { lower: defaultSession("lower"), upper: defaultSession("upper"), full: defaultSession("full") };
    for (const k of ["lower", "upper", "full"] as const) for (const i of sessionItems(k, t)) {
      const row = /warm/i.test(i.name) ? `${i.name}: ${i.target}` : i.name;
      expect(guideFor(row).length, row).toBeGreaterThan(0);
    }
    expect(guideFor("Superset: Bench press + One-arm DB row").map((g) => g.name)).toEqual(["Bench press", "One-arm DB row"]);
    expect(guideFor("Warm-up: Hip abduction machine 1x15")[0].why).toMatch(/glutes/);
    expect(guideFor("Bulgarian split squat (backpack)")[0].how).toMatch(/Back foot/);
  });
});

describe("ankle stability", () => {
  it("every gym session gets balance work right after the warm-up", () => {
    const d = week({ 0: "gym", 3: "gym" })[0];
    const w = todayWorkout(d, [])!;
    const i = w.exercises.findIndex((e) => /ankle primer/i.test(e.name));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(w.exercises[i].note).toMatch(/left side first/i);
    expect(w.why.some((x) => /ankle/i.test(x))).toBe(true);
  });
  it("every session still fits 45 minutes with the ankle primer kept", () => {
    const all: Record<number, "gym">[] = [{ 0: "gym" }, { 0: "gym", 3: "gym" }, { 0: "gym", 2: "gym", 4: "gym" }];
    for (const modes of all) {
      for (const d of week(modes).filter((x) => x.session)) {
        const w = todayWorkout(d, [])!;
        const f = fitToTime(w.exercises, 45, { light: false, hardRunToday: null, legsLight: false, tired: false });
        expect(total(f.exercises, false)).toBeLessThanOrEqual(48);
        expect(f.exercises.some((e) => /ankle primer/i.test(e.name))).toBe(true);
      }
    }
  });
});

describe("saved weeks", () => {
  it("reads old saves, and saves holding only the number of gym days or easy", async () => {
    const { parseSaved, buildWeek } = await import("./strength-plan");
    expect(parseSaved('{"2026-12-07":"gym"}')).toEqual({ modes: { "2026-12-07": "gym" } });
    expect(parseSaved('{"gymDays":2}')).toEqual({ gymDays: 2 });
    expect(parseSaved('{"easy":true}')).toEqual({ easy: true });
    const start = "2026-12-07";
    const runs = { [start]: { title: "K200s", kind: "intervals", km: 12 }, [addDays(start, 2)]: { title: "Rolling 300s", kind: "tempo", km: 12 }, [addDays(start, 5)]: { title: "24km Long Run", kind: "long", km: 24 } };
    for (const n of [0, 1, 2, 3]) {
      const w = buildWeek(start, "2026-12-01", { runs, mobility: {}, done: {}, saved: { [start]: parseSaved(JSON.stringify({ gymDays: n }))! } });
      expect(w.days.filter((d) => d.session).length).toBe(n);
      expect(w.gymDays).toBe(n);
    }
  });
});

describe("loads earned from history (C5)", () => {
  const FULL = "🏋️ Full body\n\n• Hip Thrust (Machine): 60×10, 80×8, 80×10, 80×10\n• Bench Press (Barbell): 60×12, 70×8, 80×5, 70×8\n\n— synced by hevy2garmin";
  const hist = [
    { id: 1, name: "Lower", type: "strength_training", start_local: "2026-11-23 18:00", description: LOWER },
    { id: 2, name: "Full body", type: "strength_training", start_local: "2026-11-26 18:00", description: FULL },
  ] as unknown as Parameters<typeof todayWorkout>[1];
  const wk = (k: "lower" | "full") => {
    const d = week({ 0: "gym", 3: "gym" }).find((x) => x.session)!;
    return { ...d, date: "2026-12-02", session: k };
  };
  it("hip thrust 4x8 @ 85 (not the template's 100), bench top set 82.5, with the reasoning", () => {
    const w = todayWorkout(wk("full"), hist)!;
    const ht = w.exercises.find((e) => /hip thrust/i.test(e.name))!;
    expect(ht.target).toBe("4x8 @ 85");
    expect(ht.rx).toBe("Last: 80×10 → today 4×8 @ 85 (+5 kg).");
    const bench = w.exercises.find((e) => /bench/i.test(e.name))!;
    expect(bench.target).toMatch(/^3 rounds: 1x4-5 @ 82\.5 \+ 2x6 @ 77\.5/);
  });
  it("squat 82.5 after 80×5, but held at 80 after a session GT called heavy", () => {
    expect(todayWorkout(wk("lower"), hist)!.exercises.find((e) => /squat/i.test(e.name))!.target).toBe("3x5 @ 82.5");
    const held = todayWorkout(wk("lower"), hist, undefined, undefined, [], { "2026-11-23": { rpe: 8, heavy: true, pain: false } })!;
    expect(held.exercises.find((e) => /squat/i.test(e.name))!.target).toBe("3x5 @ 80");
  });
});
