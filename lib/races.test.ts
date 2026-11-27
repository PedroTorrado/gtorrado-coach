import { describe, expect, it } from "vitest";
import { mergeRaces, raceName, raceTarget, raceWeekTips, shortName } from "./races";

const silvestre = { date: "2026-12-26", title: "LIDL São Silvestre de Lisboa", distanceKm: 10, segments: [{ label: "10km race at 4:00-4:05/km", km: 10 }] };
const london = { date: "2027-04-25", title: "TCS London Marathon Day 2", distanceKm: 42.2, segments: [{ label: "Marathon race at 3:55-4:25/km" }] };

describe("races", () => {
  it("cleans Runna race names", () => {
    expect(raceName("LIDL São Silvestre de Lisboa")).toBe("São Silvestre de Lisboa");
    expect(shortName("São Silvestre de Lisboa")).toBe("São Silvestre");
    expect(shortName("TCS London Marathon")).toBe("London");
    expect(shortName("Cascais Half")).toBe("Cascais Half");
  });
  it("reads Runna's target range", () => {
    expect(raceTarget(silvestre)).toEqual({ paceLo: 240, paceHi: 245, timeLo: 2400, timeHi: 2450 });
  });
  it("adds Runna's extra races to the fixed ones, in date order, without doubling London", () => {
    const r = mergeRaces("2026-11-27", [silvestre, london]);
    expect(r.map((x) => x.short)).toEqual(["São Silvestre", "Cascais Half", "London"]);
    expect(r[0]).toMatchObject({ daysToGo: 29, priority: "B", distanceKm: 10 });
    expect(r[2].priority).toBe("A");
  });
  it("drops races once they're past", () => {
    expect(mergeRaces("2026-12-27", [silvestre]).map((x) => x.short)).toEqual(["Cascais Half", "London"]);
  });
  it("adds a Christmas tip for a race on Boxing Day", () => {
    const [race] = mergeRaces("2026-11-27", [silvestre]);
    expect(raceWeekTips(race).some((t) => t.title === "Christmas")).toBe(true);
    expect(raceWeekTips(race)[0].text).toContain("4:05/km");
  });
});
