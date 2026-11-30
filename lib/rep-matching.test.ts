import { describe, expect, it } from "vitest";
import { parseRunna, planSteps, repReview, warmupLap } from "./runna";
import { workoutSteps } from "./garmin";
import { coachReview } from "./session-review";
import type { ActivitySummary } from "./garmin";

// 30 Nov "Over and Unders 2km": the watch's own laps (1 km autolaps tagged with their workout step and type).
const LAPS = [
  [0, "WARMUP", 1000, 344.6], [0, "WARMUP", 1000, 324.4],
  [1, "ACTIVE", 1000, 270.4], [1, "ACTIVE", 1000, 259.1], [2, "ACTIVE", 1000, 234.3], [2, "ACTIVE", 1000, 233.7],
  [1, "ACTIVE", 1000, 262.9], [1, "ACTIVE", 1000, 266.4], [2, "ACTIVE", 1000, 231.6], [2, "ACTIVE", 1000, 233.3],
  [4, "REST", 128.7, 90], [5, "COOLDOWN", 1000, 331.4], [5, "COOLDOWN", 1000, 321.9], [null, "COOLDOWN", 4, 1.3],
].map(([i, t, d, s]) => ({ wktStepIndex: i as number | null, intensityType: t as string, distance: d as number, duration: s as number }));

const plan = (body: string, laps = "") => `📊 Summary:\nDistance: 12km\n\n📋 Description:\n${body}${laps ? `\n\n♻️ Laps:\n${laps}` : ""}\n📲 x`;
const OVERS = plan("2km warm up at a conversational pace (no faster than 4:55/km)\n\nRepeat the following 2x:\n----------\n2km at 4:25/km\n2km at 3:50/km\n----------\n\n90s walking rest\n\n2km cool down at a conversational pace (or slower!)",
  "2.00 km @ 5:34 /km\n2.00 km @ 4:24 /km\n2.00 km @ 3:53 /km\n2.00 km @ 4:24 /km\n2.00 km @ 3:52 /km\n0.13 km @ 11:39 /km\n2.00 km @ 5:26 /km");

describe("Garmin workout steps", () => {
  const steps = workoutSteps(LAPS)!;
  it("groups the autolaps into the steps the watch ran", () => {
    expect(steps.map((s) => [s.intensity, s.km, s.pace])).toEqual([
      ["warmup", 2, "5:35"], ["active", 2, "4:25"], ["active", 2, "3:54"], ["active", 2, "4:25"], ["active", 2, "3:52"], ["rest", 0.13, "11:39"], ["cooldown", 2, "5:27"],
    ]);
  });
  it("is null for a run without a structured workout", () => {
    expect(workoutSteps([{ intensityType: "ACTIVE", distance: 1000, duration: 300 }])).toBeNull();
    expect(workoutSteps(null)).toBeNull();
  });
  it("matches each pace to its own reps, never the warm-up", () => {
    const p = parseRunna("🏃 Over and Unders 2km", OVERS);
    expect(repReview(p.segments, undefined, steps).map((r) => [r.target, r.done, r.range])).toEqual([["4:25", 2, "4:25-4:25"], ["3:50", 2, "3:52-3:54"]]);
    expect(warmupLap(p.segments, undefined, steps)?.pace).toBe("5:35");
    expect(warmupLap(p.segments, p.actual?.laps, steps)?.pace).toBe("5:34");
  });
  it("uses Runna's paces when its laps are the same steps, with the watch's types", () => {
    const p = parseRunna("🏃 Over and Unders 2km", OVERS);
    expect(repReview(p.segments, p.actual?.laps, steps).map((r) => [r.target, r.range, r.onPace])).toEqual([["4:25", "4:24-4:24", 2], ["3:50", "3:52-3:53", 2]]);
  });
});

describe("rep matching never takes the warm-up or cool-down for a rep", () => {
  it("unrolls repeat blocks in the order they're run", () => {
    const p = parseRunna("🏃 Over and Unders", OVERS);
    expect(planSteps(p.segments).map((k) => p.segments[k].pace ?? "easy")).toEqual(["easy", "4:25", "3:50", "4:25", "3:50", "easy"]);
  });
  it("Runna laps only: a same-length warm-up and cool-down stay out", () => {
    const p = parseRunna("🏃 Over and Unders", OVERS);
    expect(repReview(p.segments, p.actual?.laps).map((r) => r.paces.length)).toEqual([2, 2]);
    expect(repReview(p.segments, p.actual?.laps)[0].range).toBe("4:24-4:24");
  });
  it("1 km warm-up before 1 km reps, with a missed last rep", () => {
    const p = parseRunna("🏃 Intervals", plan("1km warm up at a conversational pace (no faster than 5:00/km)\n\n5 reps of:\n• 1km at 3:40/km, 90s walking rest\n\n1km cool down at a conversational pace",
      "1.00 km @ 5:20 /km\n1.00 km @ 3:41 /km\n0.20 km @ 9:00 /km\n1.00 km @ 3:39 /km\n0.20 km @ 9:00 /km\n1.00 km @ 3:42 /km\n0.20 km @ 9:00 /km\n1.00 km @ 3:44 /km\n0.20 km @ 9:00 /km\n1.00 km @ 5:30 /km"));
    const steps = [["warmup", 1, "5:20"], ["active", 1, "3:41"], ["rest", 0.2, "9:00"], ["active", 1, "3:39"], ["rest", 0.2, "9:00"], ["active", 1, "3:42"], ["rest", 0.2, "9:00"], ["active", 1, "3:44"], ["rest", 0.2, "9:00"], ["cooldown", 1, "5:30"]]
      .map(([intensity, km, pace]) => ({ intensity: intensity as string, km: km as number, pace: pace as string }));
    for (const r of [repReview(p.segments, p.actual?.laps)[0], repReview(p.segments, p.actual?.laps, steps)[0]]) {
      expect(r.done).toBe(4);
      expect(r.paces).toEqual([221, 219, 222, 224]);
    }
  });
  it("two blocks at different paces and lengths each get their own laps", () => {
    const p = parseRunna("🏃 Broken", plan("2km warm up at a conversational pace\n\n3 reps of:\n• 1km at 3:45/km, 60s walking rest\n\n2km at 4:05/km\n\n2km cool down at a conversational pace",
      "2.00 km @ 5:30 /km\n1.00 km @ 3:44 /km\n0.15 km @ 9:00 /km\n1.00 km @ 3:46 /km\n0.15 km @ 9:00 /km\n1.00 km @ 3:45 /km\n0.15 km @ 9:00 /km\n2.00 km @ 4:04 /km\n2.00 km @ 5:25 /km"));
    const reps = repReview(p.segments, p.actual?.laps);
    expect(reps.map((r) => [r.target, r.range])).toEqual([["3:45", "3:44-3:46"], ["4:05", "4:04"]]);
  });
  it("the coach review of 30 Nov, read from the watch's steps", () => {
    const p = parseRunna("🏃 Over and Unders 2km", OVERS);
    const a = { id: 2, type: "running", start_local: "2026-11-30 08:07:21", distance_km: 12.13, avg_pace: "4:41/km", steps: workoutSteps(LAPS),
      hr_zones: { z1_min: 0.4, z2_min: 7, z3_min: 13.2, z4_min: 19.3, z5_min: 16.7 } } as ActivitySummary;
    const r = coachReview(a, { date: "2026-11-30", kind: p.kind, title: p.title, distanceKm: 12, easyPaceLimit: p.easyPaceLimit, segments: p.segments, actual: p.actual }, p.kind, null, [])!;
    const all = [r.headline, ...r.went, ...r.work].join("\n");
    expect(r.headline).toMatch(/^Excellent session/);
    expect(all).toMatch(/2 km reps right on 4:25: 4:24, 4:24/);
    expect(all).toMatch(/2 km reps right on 3:50: 3:53, 3:52/);
    expect(all).toMatch(/Warm-up at 5:34\/km/);
  });
});
