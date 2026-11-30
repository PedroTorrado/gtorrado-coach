import { describe, expect, it } from "vitest";
import { parseRunna, repReview } from "./runna";
import { workoutNotes } from "./review";
import type { ActivitySummary } from "./garmin";

// Runna's completed event for 26 Nov: no "Intervals • 13km" header, and a title that names no run type.
const DESC = `📊 Summary:\nDistance: 13.38km\nTime: 1:06:58\nAvg Pace: 5:00 /km\n\n📋 Description:\n3km warm up at a conversational pace (no faster than 4:55/km), 90s walking rest\n\n4 reps of:\n• 1.2km at 3:45/km, 120s walking rest\n• 400m at 3:30/km, 60s walking rest\n\n2.6km cool down at a conversational pace (or slower!)\n\n♻️ Laps:\n3.00 km @ 5:31 /km\n0.17 km @ 8:35 /km\n1.20 km @ 3:45 /km\n0.19 km @ 10:18 /km\n0.40 km @ 3:29 /km\n0.11 km @ 8:43 /km\n1.20 km @ 3:42 /km\n0.19 km @ 10:22 /km\n0.40 km @ 3:35 /km\n0.11 km @ 9:13 /km\n1.20 km @ 3:42 /km\n0.19 km @ 10:26 /km\n0.40 km @ 3:29 /km\n0.11 km @ 9:19 /km\n1.20 km @ 3:43 /km\n0.19 km @ 10:45 /km\n0.40 km @ 3:19 /km\n0.10 km @ 9:54 /km\n2.60 km @ 5:09 /km\n0.01 km @ 4:58 /km\n📲 View in the Runna app: https://club.runna.com/n9Tx/activities?activityId=garmin-25203672759`;

describe("a completed Runna session with a vague title", () => {
  const p = parseRunna("🏃 Broken Miles", DESC);
  it("is read as intervals from its structure, with the planned distance", () => {
    expect(p.kind).toBe("intervals");
    expect(p.distanceKm).toBe(12);
    expect(p.actual?.laps).toHaveLength(20);
  });
  it("reviews the reps against target, never as an easy run", () => {
    const reps = repReview(p.segments, p.actual?.laps);
    expect(reps.map((r) => [r.km, r.done, r.onPace])).toEqual([[1.2, 4, 4], [0.4, 4, 2]]);
    const a = { id: 1, type: "running", name: "Kensington and Chelsea - W5 Thu Intervals - Broken Miles", start_local: "2026-11-26 09:04:53", distance_km: 13.38, avg_pace: "5:00/km", avg_hr: 159,
      hr_zones: { z1_min: 0.3, z2_min: 8, z3_min: 20.2, z4_min: 20.6, z5_min: 17.7 } } as ActivitySummary;
    const notes = workoutNotes(a, { date: "2026-11-26", kind: p.kind, title: p.title, distanceKm: p.distanceKm, easyPaceLimit: p.easyPaceLimit, segments: p.segments, actual: p.actual }, "2026-11-26");
    expect(notes.some((n) => /easy run/i.test(n.text))).toBe(false);
    expect(notes.map((n) => n.text).join("\n")).toMatch(/Quality session done[\s\S]*1\.2 km reps: all 4 on target \(3:42-3:45\/km vs 3:45\)[\s\S]*400 m reps/);
    // Even with no plan row, the Garmin name says intervals.
    expect(workoutNotes(a, { date: "2026-11-26", kind: "other", title: "Broken Miles", distanceKm: null, easyPaceLimit: null }, "2026-11-26").some((n) => /easy run/i.test(n.text))).toBe(false);
  });
});

import { coachReview } from "./session-review";
describe("coach review", () => {
  it("reads like a coach: reps, context and what's next", () => {
    const p = parseRunna("🏃 Broken Miles", DESC);
    const a = { id: 1, type: "running", name: "W5 Thu Intervals - Broken Miles", start_local: "2026-11-26 09:04:53", distance_km: 13.38, avg_pace: "5:00/km", avg_hr: 159, avg_cadence: 167, aerobic_te: 4.3, anaerobic_te: 3.4, training_load: 327,
      hr_zones: { z1_min: 0.3, z2_min: 8, z3_min: 20.2, z4_min: 20.6, z5_min: 17.7 } } as ActivitySummary;
    const plan = { date: "2026-11-26", kind: p.kind, title: p.title, distanceKm: p.distanceKm, easyPaceLimit: p.easyPaceLimit, segments: p.segments, actual: p.actual };
    const r = coachReview(a, plan, "intervals", { date: "2026-11-26", sleep: { total_h: 7.68 }, hrv: { status: "BALANCED" }, training_readiness: { score: 72 } },
      [{ date: "2026-11-27", kind: "easy", title: "Easy Run", distanceKm: 12, easyPaceLimit: "5:05" }, { date: "2026-11-28", kind: "long", title: "Long Run 26km", distanceKm: 26, easyPaceLimit: null }])!;
    expect(r.headline).toMatch(/^Good session/);
    expect(r.went.join(" ")).toMatch(/1\.2 km reps right on 3:45: 3:45, 3:42, 3:42, 3:43/);
    expect(r.went.join(" ")).toMatch(/16 s\/km quicker than marathon goal pace/);
    expect(r.went.join(" ")).toMatch(/Warm-up at 5:31\/km/);
    expect(r.work.join(" ")).toMatch(/400 m reps went 3:29, 3:35, 3:29, 3:19 against 3:30 \(2 on target, 1 quicker, 1 slower\). The last one turned into a sprint finish/);
    expect(r.next.join(" ")).toMatch(/Long Run 26km on Saturday/);
    expect(r.next.join(" ")).toMatch(/Tomorrow's Easy Run is recovery: no faster than 5:05/);
  });
});

// Runna's completed event for 30 Nov: the warm-up is the same 2 km as the reps, and the repeat block alternates two paces.
const OVERS = `📊 Summary:\nDistance: 12.13km\nTime: 56:45\nAvg Pace: 4:40 /km\n\n📋 Description:\n2km warm up at a conversational pace (no faster than 4:55/km)\n\nRepeat the following 2x:\n----------\n2km at 4:25/km\n2km at 3:50/km\n----------\n\n90s walking rest\n\n2km cool down at a conversational pace (or slower!)\n\n♻️ Laps:\n2.00 km @ 5:34 /km\n2.00 km @ 4:24 /km\n2.00 km @ 3:53 /km\n2.00 km @ 4:24 /km\n2.00 km @ 3:52 /km\n0.13 km @ 11:39 /km\n2.00 km @ 5:26 /km\n📲 View in the Runna app: https://club.runna.com/n9Tx/activities?activityId=garmin-25242897061`;

describe("over and unders: warm-up the same length as the reps", () => {
  const p = parseRunna("🏃 Over and Unders 2km", OVERS);
  it("leaves the warm-up and cool-down out and gives each pace its own reps", () => {
    const reps = repReview(p.segments, p.actual?.laps);
    expect(reps.map((r) => [r.target, r.done, r.onPace, r.range])).toEqual([["4:25", 2, 2, "4:24-4:24"], ["3:50", 2, 2, "3:52-3:53"]]);
  });
  it("reviews it as an on-target session, warm-up separate", () => {
    const a = { id: 2, type: "running", name: "W6 Mon Tempo - Over and Unders 2", start_local: "2026-11-30 08:07:21", distance_km: 12.13, avg_pace: "4:41/km", avg_hr: 162,
      hr_zones: { z1_min: 0.4, z2_min: 7, z3_min: 13.2, z4_min: 19.3, z5_min: 16.7 } } as ActivitySummary;
    const plan = { date: "2026-11-30", kind: p.kind, title: p.title, distanceKm: p.distanceKm, easyPaceLimit: p.easyPaceLimit, segments: p.segments, actual: p.actual };
    const r = coachReview(a, plan, p.kind, null, [])!;
    const all = [r.headline, ...r.went, ...r.work].join("\n");
    expect(r.headline).toMatch(/^Excellent session/);
    expect(all).toMatch(/2 km reps right on 4:25: 4:24, 4:24/);
    expect(all).toMatch(/2 km reps right on 3:50: 3:53, 3:52/);
    expect(all).toMatch(/Warm-up at 5:34\/km/);
    expect(all).not.toMatch(/5:34, /);
  });
});
