import { describe, expect, it } from "vitest";
import { buildGame, levelFor } from "./game";
import type { ActivitySummary, DaySummary } from "./garmin";

describe("levelFor", () => {
  it("steps up at 250, 750, 1500 XP", () => {
    expect(levelFor(0)).toEqual({ level: 1, levelXp: 0, nextLevelXp: 250 });
    expect(levelFor(250).level).toBe(2);
    expect(levelFor(749)).toEqual({ level: 2, levelXp: 499, nextLevelXp: 500 });
    expect(levelFor(1500).level).toBe(4);
  });
});

describe("buildGame", () => {
  it("scores XP, rings, streaks and badges", () => {
    const acts: ActivitySummary[] = [
      { id: 1, type: "running", start_local: "2026-11-21 10:52:01", distance_km: 22.01, avg_pace: "4:33/km" },
      { id: 2, type: "running", start_local: "2026-11-23 08:22:22", distance_km: 12.25, avg_pace: "4:50/km" },
      { id: 3, type: "strength_training", start_local: "2026-11-23 19:00:00" },
    ];
    const plan = [
      { date: "2026-11-21", kind: "long", completed: true, distanceKm: 22 },
      { date: "2026-11-23", kind: "tempo", completed: true, distanceKm: 12 },
      { date: "2026-11-25", kind: "easy", completed: false, distanceKm: 8 },
    ];
    const days: DaySummary[] = ["2026-11-21", "2026-11-22", "2026-11-23"].map((date) => ({ date, sleep: { total_h: 7.2 } }));
    const g = buildGame("2026-11-23", acts, plan, [{ date: "2026-11-23" }, { date: "2026-11-26" }], days);
    // 34.26 km × 10 + 2 plan runs × 50 + 1 gym × 40 + 3 nights × 20
    expect(g.xp).toBe(Math.round(342.6 + 100 + 40 + 60));
    expect(g.rings.map((r) => [r.key, r.value, r.max])).toEqual([["run", 12.3, 20], ["gym", 1, 2], ["sleep", 1, 7]]);
    expect(g.streaks.find((s) => s.key === "runs")?.count).toBe(1); // 23 Nov is today, so only 21 Nov is in the past
    expect(g.streaks.find((s) => s.key === "sleep")?.count).toBe(3);
    expect(g.badges.find((b) => b.key === "half")?.earned).toBe("2026-11-21");
    expect(g.badges.find((b) => b.key === "fast10")?.earned).toBeNull(); // 4:33/km is just outside 4:30
    expect(g.badges.find((b) => b.key === "thirty")?.progress).toEqual({ value: 22, max: 30 });
  });
});
