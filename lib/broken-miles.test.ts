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
