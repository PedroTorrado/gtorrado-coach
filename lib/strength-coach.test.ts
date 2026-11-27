import { describe, expect, it } from "vitest";
import { buildStrengthCoach, parseSession } from "./strength-coach";
import type { ActivitySummary } from "./garmin";

const lower1 = { id: 1, type: "strength_training", name: "Lower", start_local: "2026-11-18 19:44:16", description: "🏋️ Lower\n\n• Warm Up: 7min11s\n• Pogo Hops: 15, 15, 15\n• Squat (Barbell): 20×12, 60×8, 80×5, 60×8\n• Dumbbell Step Up: 24×16, 24×18, 24×16\n• Seated Calf Raise: 60×8, 60×8, 50×10\n• Copenhagen Plank: 1min15s, 1min15s\n\n— synced by hevy2garmin" } as ActivitySummary;
const lower2 = { id: 2, type: "strength_training", name: "Lower", start_local: "2026-11-23 19:21:05", description: "🏋️ Lower\n\n• Warm Up: 4min26s\n• Pogo Hops: 15, 15, 15\n• Dumbbell Step Up: 24×16, 24×18, 24×20\n• Squat (Barbell): 20×20, 60×10, 80×5\n• Copenhagen Plank: 1min5s, 1min5s, 1min11s\n• Seated Calf Raise: 50×8, 50×10, 50×12\n\n— synced by hevy2garmin" } as ActivitySummary;
const old = { id: 3, type: "strength_training", name: "Lower", start_local: "2026-11-09 20:11:30", description: "• Squat (Barbell): 3 sets · 80.0kg × 12\n• Seated Calf Raise: 3 sets · 60.0kg × 8" } as ActivitySummary;

describe("strength coach", () => {
  it("parses both Hevy formats", () => {
    expect(parseSession(lower1)!.exercises.find((e) => e.name === "Squat (Barbell)")!.sets).toHaveLength(4);
    expect(parseSession(old)!.exercises[0].sets).toEqual([{ kg: 80, reps: 12 }, { kg: 80, reps: 12 }, { kg: 80, reps: 12 }]);
  });
  it("reviews the last session against the one before", () => {
    const c = buildStrengthCoach("2026-11-24", [old, lower1, lower2], [], []);
    const by = Object.fromEntries(c.last!.changes.map((x) => [x.name, x]));
    expect(by["Dumbbell Step Up"].verdict).toBe("up");
    expect(by["Seated Calf Raise"].verdict).toBe("down");
    expect(c.coverage.find((x) => x.key === "single")!.done).toBe(true);
    expect(c.lifts.find((l) => l.key === "squat")!.points.length).toBe(3);
  });
  it("flags leg day the day before a key run", () => {
    const c = buildStrengthCoach("2026-11-24", [lower2], [], [{ date: "2026-11-24", kind: "long", title: "22km Long Run" }]);
    expect(c.fit.timing[0].tone).toBe("watch");
  });
});
