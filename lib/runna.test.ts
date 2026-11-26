import { describe as d, expect, it } from "vitest";
import { describe, parseRunna } from "./runna";

const LINK = "\n\n📲 View in the Runna app: https://club.runna.com/x";

d("parseRunna", () => {
  it("parses a tempo with a pace range and rest", () => {
    const p = parseRunna("🏃 Tempo 5km • 12km",
      "Tempo • 12km • 55m - 1h0m\n\n4km warm up at a conversational pace (no faster than 4:55/km)\n\n5km at 4:00/km (3:50-4:10/km), 150s walking rest\n\n3km cool down at a conversational pace (or slower!)" + LINK);
    expect(p.kind).toBe("tempo");
    expect(p.distanceKm).toBe(12);
    expect([p.durationMin, p.durationMaxMin]).toEqual([55, 60]);
    expect(p.easyPaceLimit).toBe("4:55");
    expect(p.segments).toHaveLength(3);
    expect(p.segments[1]).toMatchObject({ km: 5, pace: "4:00", paceMin: "3:50", paceMax: "4:10", rest: "150s walking rest" });
    expect(p.completed).toBe(false);
    expect(describe(p)).toBe("4km easy, 5km @ 4:00 (3:50-4:10), 3km easy");
  });

  it("parses rep blocks in metres", () => {
    const p = parseRunna("🏃 Drop Set • 14km",
      "Intervals • 14km • 1h10m - 1h20m\n\n4km warm up at a conversational pace (no faster than 4:55/km), 90s walking rest\n\n2 reps of:\n• 1km at 3:40/km, 90s walking rest\n\n2 reps of:\n• 800m at 3:35/km, 90s walking rest\n\n2 reps of:\n• 200m at 3:15/km, 90s walking rest\n\n4km cool down at a conversational pace (or slower!)" + LINK);
    expect(p.kind).toBe("intervals");
    expect(p.segments.map((s) => [s.reps, s.km, s.pace])).toEqual([
      [undefined, 4, undefined], [2, 1, "3:40"], [2, 0.8, "3:35"], [2, 0.2, "3:15"], [undefined, 4, undefined],
    ]);
    expect(describe(p)).toContain("2× 800m @ 3:35");
  });

  it("parses 'Repeat the following' blocks", () => {
    const p = parseRunna("🏃 Over and Unders 1km • 13km",
      "Tempo • 13km • 55m - 1h0m\n\n2.5km warm up at a conversational pace (no faster than 4:55/km)\n\nRepeat the following 4x:\n----------\n1km at 4:10/km\n1km at 3:50/km\n----------\n\n90s walking rest\n\n2.5km cool down at a conversational pace (or slower!)" + LINK);
    expect(p.segments.map((s) => [s.reps, s.km, s.pace])).toEqual([
      [undefined, 2.5, undefined], [4, 1, "4:10"], [4, 1, "3:50"], [undefined, 2.5, undefined],
    ]);
    expect(p.segments[2].rest).toBe("90s walking rest");
  });

  it("parses a progressive long run", () => {
    const p = parseRunna("🏃 22km Progressive Long Run • 22km",
      "Long Run • 22km • 1h30m - 1h50m\n\n5km at a conversational pace\n5km at 4:45/km\n6km at 4:35/km\n6km at 4:15/km" + LINK);
    expect(p.kind).toBe("long");
    expect(p.title).toBe("22km Progressive Long Run");
    expect(p.segments.map((s) => s.pace ?? "easy")).toEqual(["easy", "4:45", "4:35", "4:15"]);
    expect([p.durationMin, p.durationMaxMin]).toEqual([90, 110]);
  });

  it("parses an easy run", () => {
    const p = parseRunna("🏃 12km Easy Run • 12km",
      "Easy Run • 12km • 55m - 1h10m\n\n12km easy run at a conversational pace (no faster than 4:55/km). This is a limit, not a target - run at whatever pace feels truly easy!" + LINK);
    expect(p).toMatchObject({ kind: "easy", distanceKm: 12, easyPaceLimit: "4:55", confident: true });
  });

  it("parses a stretch session without segments", () => {
    const p = parseRunna("🧎‍♂️ Stretch & Stability Session 20 • 25m",
      "Stretch • 25m\n\nThis Stretch & Stability sessions taps into glute activation...\n\nYou’ll need a wall for this one." + LINK);
    expect(p).toMatchObject({ kind: "stretch", durationMin: 25, segments: [], confident: true });
  });

  it("parses a completed run with its Garmin activity", () => {
    const p = parseRunna("🏃 7km Easy Run",
      "📊 Summary:\nDistance: 7.54km\nTime: 45:01\nAvg Pace: 5:58 /km\n\n📋 Description:\n7km easy run at a conversational pace (no faster than 4:55/km). This is a limit, not a target - run at whatever pace feels truly easy!\n\n♻️ Laps:\n7.00 km @ 5:58 /km\n0.54 km @ 5:58 /km\n📲 View in the Runna app: https://club.runna.com/n9Tx/activities?activityId=garmin-25128502553");
    expect(p).toMatchObject({
      kind: "easy", completed: true, garminActivityId: 25128502553, distanceKm: 7, easyPaceLimit: "4:55",
      actual: { distanceKm: 7.54, time: "45:01", avgPace: "5:58" },
    });
    expect(p.title).toBe("7km Easy Run");
  });

  it("counts the whole run when a completed event's name only gives the main block", () => {
    const p = parseRunna("🏃 Tempo 5km", "📊 Summary:\nDistance: 12.25km\nTime: 59:16\nAvg Pace: 4:50 /km\n\n📋 Description:\n4km warm up at a conversational pace (no faster than 4:55/km)\n\n5km at 4:00/km (3:50-4:10/km), 150s walking rest\n\n3km cool down at a conversational pace (or slower!)\n\n♻️ Laps:\n4.00 km @ 5:19 /km\n📲");
    expect(p.distanceKm).toBe(12);
  });
});
