import { describe, expect, it } from "vitest";
import { modeOf, timeIn, travelPlans, tripsFrom, type CalEvent, type PlannedRun } from "./travel";

const ev = (p: Partial<CalEvent>): CalEvent => ({ id: Math.random().toString(), calendar: "travel", title: "", description: null, location: null, startDate: "2026-12-04", endDate: "2026-12-06", startAt: null, allDay: true, ...p });
const runs: PlannedRun[] = [
  { date: "2026-12-02", title: "800m Repeats", kind: "intervals", km: 11 },
  { date: "2026-12-04", title: "23km Long Run", kind: "long", km: 23 },
  { date: "2026-12-05", title: "12km Easy Run", kind: "easy", km: 12 },
];

describe("trips", () => {
  it("reads the mode and the time; the Eurostar is a train, not a flight", () => {
    expect(modeOf("Eurostar to Paris")).toBe("train");
    expect(modeOf("BA 432 LHR-LIS")).toBe("flight");
    expect(timeIn("Eurostar 18:01 St Pancras")).toBe(18 * 60 + 1);
  });
  it("merges the Paris trip listed twice", () => {
    const t = tripsFrom([ev({ title: "Paris", description: "Eurostar 18:01" }), ev({ calendar: "primary", title: "Eurostar Paris", allDay: false, startAt: "2026-12-04T18:01:00Z" })]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ mode: "train", departMin: 18 * 60 + 1 });
  });
});

describe("travel days (Fri 4 Dec, Eurostar in the evening)", () => {
  it("the morning long run is not a clash: a travel-day plan with journey food and Saturday's kit", () => {
    const [p] = travelPlans(tripsFrom([ev({ title: "Paris", description: "Eurostar 18:01" })]), runs);
    expect(p.kind).toBe("travel-day");
    if (p.kind !== "travel-day") return;
    expect(p.lines.join(" ")).toMatch(/23km Long Run stays this morning, then a carb \+ protein recovery breakfast/);
    expect(p.lines.join(" ")).toMatch(/Pack kit for 12km Easy Run on Sat/);
    expect(p.lines.join(" ")).toMatch(/Late arrival/);
  });
  it("no time: ask", () => {
    expect(travelPlans(tripsFrom([ev({ title: "Paris" })]), runs)[0].kind).toBe("ask-time");
  });
  it("an 11:00 train is a clash: options keep hard days apart", () => {
    const [p] = travelPlans(tripsFrom([ev({ title: "Paris", description: "Eurostar 11:00" })]), runs);
    expect(p.kind).toBe("clash");
    if (p.kind !== "clash") return;
    const labels = p.options.map((o) => o.label);
    expect(labels[0]).toMatch(/Run 23km Long Run Fri 07:05, before the 11:00 train/);
    // Saturday's easy run sits next to nothing hard on Sunday, so the long run can move to Sat; Thu is next to Wed's 800s.
    expect(labels.some((l) => /to Sat/.test(l))).toBe(true);
    expect(labels.some((l) => /to Thu/.test(l))).toBe(false);
    expect(p.options.find((o) => o.key === "later")!.runna).toEqual(['Move "23km Long Run" from Fri 04 to Sat 05.', 'Move "12km Easy Run" to Fri 04.']);
  });
});
