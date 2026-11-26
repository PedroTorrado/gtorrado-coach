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
it("GT's numbers on 26 Nov: now near Garmin's 3:13, sub-3:00 within reach", () => {
  const p = predictMarathon({ vo2max: 56.3, race: null, longestKm: 22, weeklyKm: 65, adherence: 0.74, weeksLeft: 21, peakLongKm: 34, peakWeekKm: 95 })!;
  expect(p.now[0]).toBeLessThan(3 * 3600 + 13 * 60); expect(p.now[1]).toBeGreaterThan(3 * 3600 + 13 * 60);
  expect(p.endMid).toBeLessThan(3 * 3600); expect(p.now[1] - p.now[0]).toBeLessThanOrEqual(360);
  expect(p.needVdot).toBeGreaterThan(52); expect(p.needVdot).toBeLessThan(58);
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
