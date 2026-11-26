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
it("GT's numbers on 26 Nov: now near Garmin's 3:13, sub-2:45 a stretch", () => {
  const p = predictMarathon({ vo2max: 56.3, race: null, longestKm: 22, weeklyKm: 65, adherence: 0.74, weeksLeft: 21, peakLongKm: 34, peakWeekKm: 95 })!;
  expect(p.now[0]).toBeLessThan(3 * 3600 + 13 * 60); expect(p.now[1]).toBeGreaterThan(3 * 3600 + 13 * 60);
  expect(p.end[0]).toBeGreaterThan(2 * 3600 + 45 * 60); expect(p.now[1] - p.now[0]).toBeLessThanOrEqual(360);
  expect(p.needVdot).toBeGreaterThan(58); expect(p.needVdot).toBeLessThan(64);
  console.log(p.now.map(hms), p.end.map(hms), p.needVdot.toFixed(1));
});
