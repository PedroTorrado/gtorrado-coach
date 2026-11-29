import { describe, expect, it } from "vitest";
import { buildLogged, carryForward, EMPTY_CHECKIN, openQuestions, reviewLogged, watchExercises, watchName } from "./strength-log";
import type { ActivitySummary } from "./garmin";

const full = { id: 2, type: "strength_training", name: "Full Body", start_local: "2026-11-26 17:02:47", duration_min: 54.8, avg_hr: 105, sets: 22, reps: 218,
  hr_zones: { z1_min: 29.1, z2_min: 4.2, z3_min: 0.7 },
  description: "🏋️ Full Body\n\n• Warm Up: 4min5s\n• Lying Leg Curl (Machine): 50×12, 50×12, 60×10\n• Hip Thrust (Machine): 60×10, 80×8, 80×10, 80×10\n• Pull Up: 7, 5, 5\n• Dead Bug: 20\n\n— synced by hevy2garmin" } as ActivitySummary;
const before = { id: 1, type: "strength_training", name: "Full Body", start_local: "2026-11-19 17:00:00", description: "• Hip Thrust (Machine): 60×10, 70×10, 70×10" } as ActivitySummary;
const watch = { id: 3, type: "strength_training", name: "Strength", start_local: "2026-11-29 11:34:49", duration_min: 44.2, avg_hr: 102, max_hr: 152, sets: 19, reps: 193, hr_zones: { z1_min: 23.8, z2_min: 1.2, z3_min: 0.2 } } as ActivitySummary;
const watchSets = [{ exercise: "BENCH_PRESS", reps: 15 }, { exercise: "BENCH_PRESS", reps: 12 }, { exercise: "PULL_UP", reps: 7 }, { exercise: "TRICEPS_EXTENSION/BENCH_DIP", reps: 10 }, { exercise: "PULL_UP", reps: 8 }, { exercise: "SQUAT", reps: 8 }, { exercise: "UNKNOWN", reps: 6 }];
const runs = [{ date: "2026-11-30", kind: "intervals", title: "Over and Unders 2km" }];

describe("done strength sessions", () => {
  it("names and groups the watch's sets", () => {
    expect(watchName("TRICEPS_EXTENSION/BENCH_DIP")).toBe("Bench dip");
    const ex = watchExercises(watchSets);
    expect(ex.map((e) => e.name)).toEqual(["Bench press", "Pull up", "Bench dip", "Squat", "Not recognised by the watch"]);
    expect(ex[1].sets).toEqual(["7", "8"]);
  });
  it("reads Hevy sets with weights and compares with last time", () => {
    const s = buildLogged(full, [before, full], null, runs);
    expect(s.source).toBe("hevy");
    expect(s.exercises.find((e) => e.name.startsWith("Hip Thrust"))!.sets[1]).toBe("80 kg × 8");
    expect(s.exercises.find((e) => e.name.startsWith("Hip Thrust"))!.change!.verdict).toBe("up");
    expect(s.weakLinks).toContain("Core");
  });
  it("falls back to the watch until Hevy syncs, and asks the check-in questions", () => {
    const s = buildLogged(watch, [before, full, watch], watchSets, runs);
    expect(s.source).toBe("watch");
    const r = reviewLogged(s, EMPTY_CHECKIN);
    expect(r.headline).toMatch(/19 sets and 193 reps/);
    expect(r.next.join(" ")).toMatch(/Over and Unders/);
    expect(openQuestions(EMPTY_CHECKIN)).toHaveLength(4);
  });
  it("reacts to the check-in and notes", () => {
    const s = buildLogged(watch, [watch], watchSets, runs);
    const r = reviewLogged(s, { ...EMPTY_CHECKIN, rpe: 9, pain: "yes", painWhere: "left knee", notes: "slept badly, tired" });
    expect(r.work[0]).toMatch(/left knee/);
    expect(r.next.join(" ")).toMatch(/same weights/);
    expect(r.reply).toMatch(/tired day/);
    expect(carryForward("2026-11-29", { ...EMPTY_CHECKIN, pain: "yes", painWhere: "left knee" })).toMatch(/left knee/);
    expect(carryForward("2026-11-29", EMPTY_CHECKIN)).toBeNull();
  });
});

describe("notes", () => {
  it("doesn't read 'hotel' as heat, and an upper day isn't a leg day", async () => {
    const { noteReply } = await import("./strength-log");
    expect(noteReply("quick upper session at the hotel gym")).toMatch(/travel session/);
    expect(buildLogged(watch, [watch], watchSets, runs).legs).toBe(false);
  });
});
