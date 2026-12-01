import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { defaultWeek, easyWeek, LONDON, type Run } from "./strength-defaults";
import { mondayOf } from "./weeks";

const MON = "2026-12-14";
const runsFor = (start: string, w: Record<number, Run>) => Object.fromEntries(Object.entries(w).map(([i, r]) => [addDays(start, Number(i)), r]));
// Runna's week of 14 Dec: Mon intervals, Tue easy, Wed tempo, Thu easy, Fri long, Sat easy.
const WEEK: Record<number, Run> = {
  0: { title: "Fast 8-4-2s", kind: "intervals", km: 12 }, 1: { title: "11km Easy Run", kind: "easy", km: 11 },
  2: { title: "Tempo 7km", kind: "tempo", km: 11 }, 3: { title: "11km Easy Run", kind: "easy", km: 11 },
  4: { title: "24km Long Run", kind: "long", km: 24 }, 5: { title: "13km Easy Run", kind: "easy", km: 13 },
};

describe("season defaults", () => {
  it("puts legs on the hard days and upper body on an easy day, never two upper days in a row", () => {
    const d = defaultWeek(MON, runsFor(MON, WEEK), { easy: false });
    const k = (i: number) => d.kinds[addDays(MON, i)];
    expect(k(0)).toBe("lower");
    expect(k(2)).toBe("full");
    const upper = Object.entries(d.kinds).find(([, v]) => v === "upper")![0];
    expect(["easy", undefined]).toContain(runsFor(MON, WEEK)[upper]?.kind);
    expect([addDays(MON, 1), addDays(MON, 3)]).not.toContain(upper); // not next to Full body on Wed
  });
  it("an easy week has two light sessions: one legs, one upper", () => {
    const d = defaultWeek(MON, runsFor(MON, WEEK), { easy: true });
    expect(Object.values(d.kinds).sort()).toEqual(["lower", "upper"]);
  });
  it("spots an easy week from Runna's volume, and race weeks", () => {
    const runs = { ...runsFor(addDays(MON, -7), WEEK), ...runsFor(MON, { 0: { title: "Easy", kind: "easy", km: 8 }, 4: { title: "Long", kind: "long", km: 16 } }) };
    expect(easyWeek(MON, runs).easy).toBe(true);
    expect(easyWeek(addDays(MON, -7), runs).easy).toBe(false);
    expect(easyWeek("2027-02-01", {})).toMatchObject({ easy: true, reason: "Cascais Half week" });
  });
  it("London week: one upper session early on; the week after: rest", () => {
    const wk = mondayOf(LONDON);
    expect(Object.values(defaultWeek(wk, {}, { easy: true }).kinds)).toEqual(["upper"]);
    expect(Object.keys(defaultWeek(addDays(wk, 7), {}, { easy: true }).kinds)).toEqual([]);
    expect(Object.values(defaultWeek(addDays(wk, 14), {}, { easy: true }).kinds)).toEqual(["full"]);
  });
});
