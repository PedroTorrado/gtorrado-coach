import { describe, expect, it } from "vitest";
import { hms, predictMarathon, raceTime, vdotFrom } from "./predict";

describe("predict", () => {
  it("matches Daniels' tables", () => {
    expect(hms(raceTime(50))).toBe("3:10");
    expect(Math.abs(raceTime(60) - (2 * 3600 + 42 * 60 + 33))).toBeLessThan(60);
    expect(vdotFrom(21097, 87 * 60 + 22)).toBeGreaterThan(51);
  });
  it("GT today", () => {
    const p = predictMarathon({ vo2max: 56.3, race: null, longestKm: 22, weeklyKm: 65, adherence: 0.74, weeksLeft: 21, peakLongKm: 34 })!;
    console.log(p.now.map(hms), p.end.map(hms), p.basis);
  });
});
it("GT's numbers on 26 Nov: now near Garmin's 3:13, sub-2:50 needs more", () => {
  const p = predictMarathon({ vo2max: 56.3, race: null, longestKm: 22, weeklyKm: 65, adherence: 0.74, weeksLeft: 21, peakLongKm: 34, peakWeekKm: 95 })!;
  expect(p.now[0]).toBeLessThan(3 * 3600 + 13 * 60); expect(p.now[1]).toBeGreaterThan(3 * 3600 + 13 * 60);
  expect(p.endMid).toBeLessThan(3 * 3600); expect(p.now[1] - p.now[0]).toBeLessThanOrEqual(360);
  expect(p.needVdot).toBeGreaterThan(57); expect(p.needVdot).toBeLessThan(63);
  console.log(p.now.map(hms), p.end.map(hms), p.needVdot.toFixed(1));
});

it("a training run called 'Half Marathon' is not a race, and a slow 'race' doesn't drag fitness down", async () => {
  const { bestRace } = await import("./dash/running");
  const mk = (name: string, km: number, min: number, hr: number) => ({ name, distance_km: km, duration_min: min, avg_hr: hr, start_local: "2026-10-11 09:30:00", type: "running" }) as never;
  expect(bestRace([mk("Lisbon - W15 Sun Long Run - Half Marathon", 21.31, 108.6, 159)])).toBeNull();
  expect(bestRace([mk("Wandsworth Running", 5.01, 18.8, 184)])?.metres).toBe(5000);
  const base = { vo2max: 56.3, longestKm: 22, weeklyKm: 50, adherence: 0.74, weeksLeft: 21, peakLongKm: 38, peakWeekKm: 100 };
  const slow = predictMarathon({ ...base, race: { name: "x", metres: 21097, seconds: 6450, date: "11 Oct" } })!;
  const none = predictMarathon({ ...base, race: null })!;
  expect(slow.nowMid).toBe(none.nowMid);
  expect(none.nowMid).toBeLessThan(3 * 3600 + 20 * 60); expect(none.endMid).toBeLessThan(3 * 3600 + 5 * 60);
});

it("after the plan uses the quality sessions, sleep and the Cascais checkpoint", async () => {
  const { parseRunna } = await import("./runna");
  const { recentWorkouts } = await import("./dash/running");
  const r = parseRunna("🏃 Tempo 5km", "📊 Summary:\nDistance: 12.25km\nTime: 59:16\nAvg Pace: 4:50 /km\n\n📋 Description:\n4km warm up at a conversational pace (no faster than 4:55/km)\n\n5km at 4:00/km (3:50-4:10/km), 150s walking rest\n\n3km cool down at a conversational pace (or slower!)\n\n♻️ Laps:\n4.00 km @ 5:19 /km\n5.00 km @ 3:56 /km\n0.24 km @ 10:34 /km\n3.00 km @ 5:15 /km\n📲");
  const ws = recentWorkouts("2026-11-26", [{ date: "2026-11-23", kind: r.kind, title: r.title, distanceKm: r.distanceKm, completed: true, segments: r.segments, actual: r.actual }],
    [{ start_local: "2026-11-23 08:22:22", distance_km: 12.25, type: "running", hr_zones: { z4_min: 7.1, z5_min: 18.1 } } as never]);
  expect(ws).toHaveLength(1); expect(ws[0]).toMatchObject({ repKm: 5, pace: 236, strained: true });
  const base = { vo2max: 56.3, vo2Peak: 58, race: null, longestKm: 22, weeklyKm: 50, adherence: 0.74, recentAdherence: 0.9, weeksLeft: 21.4, peakLongKm: 38, peakWeekKm: 115, workouts: ws, checkpoint: { name: "Cascais Half", date: "2027-02-07", weeksToRace: 11 } };
  const tired = predictMarathon({ ...base, sleepH: 5.9 })!, rested = predictMarathon({ ...base, sleepH: 7.5 })!;
  expect(rested.endMid).toBeLessThan(tired.endMid);
  expect(tired.checkpoint!.target).toBeGreaterThan(80 * 60); expect(tired.checkpoint!.target).toBeLessThan(90 * 60);
  expect(tired.endBasis.join(" ")).toMatch(/quality session/);
});

describe("levers", () => {
  const base = { vo2max: 57, race: null, longestKm: 22, weeklyKm: 65, adherence: 0.9, weeksLeft: 21, peakLongKm: 38, peakWeekKm: 95 };
  it("prices consistency, long runs, quality sessions and sleep", () => {
    const p = predictMarathon({ ...base, recentAdherence: 0.75, sleepH: 6.5,
      workouts: [{ title: "Broken Miles", date: "2026-11-26", repKm: 1.2, reps: 4, pace: 223, strained: true }] })!;
    const by = Object.fromEntries(p.levers.map((l) => [l.key, l]));
    expect(by.consistency.secs).toBeGreaterThan(60);
    expect(by.long.kind).toBe("risk");
    expect(by.long.secs).toBeGreaterThan(120);
    expect(by.quality.kind).toBe("gain");
    expect(by.quality.secs).toBeGreaterThan(0);
    expect(by.sleep.secs).toBeGreaterThan(0);
  });
  it("shows nothing left on the table when every lever is at its best", () => {
    const p = predictMarathon({ ...base, longestKm: 38, recentAdherence: 1, sleepH: 7.5,
      workouts: [{ title: "Tempo", date: "2026-11-23", repKm: 5, reps: 1, pace: 240, strained: false }] })!;
    for (const l of p.levers) expect(l.secs).toBeLessThan(20);
  });
});
