import { describe, expect, it } from "vitest";
import { plainBriefing } from "./briefing-plain";
import type { TodayData } from "./today";

const base = {
  date: "2026-11-24", weekday: "Tuesday", planWeek: 5, races: [], otherEvents: [], todaysActivities: [],
  garminSyncedAt: null, briefing: null, strength: [],
  nutrition: { type: "quality", label: "Quality day", carbsG: [525, 525], proteinG: [130, 150], proteinHits: 4 },
} as unknown as TodayData;

describe("plainBriefing", () => {
  it("summarises recovery, the session and fuelling", () => {
    const t = { ...base, flags: [],
      readiness: { sleepH: 7.4, hrv: { now: 62, avg7: 60, avg28: 55 }, rhr: { now: 44, avg7: 45, avg28: 45 } },
      runs: [{ title: "Tempo 5km", summary: "5 km @ 4:00/km", completed: false }] } as unknown as TodayData;
    expect(plainBriefing(t)).toBe("Sleep 7.4 h, HRV 62 ms (better than usual), resting HR 44 (normal).\nToday: Tempo 5km: 5 km @ 4:00/km.\nQuality day: carbs 525-525 g, protein 130-150 g.");
  });
  it("puts a warning flag in place of fuelling and handles missing data", () => {
    const t = { ...base, readiness: null, runs: [], flags: [{ level: "warn", code: "short-sleep", text: "Under 6 h sleep." }] } as unknown as TodayData;
    expect(plainBriefing(t)).toBe("No Garmin data for today yet: sync your watch.\nRest day: no run or gym planned.\nUnder 6 h sleep.");
  });
});
