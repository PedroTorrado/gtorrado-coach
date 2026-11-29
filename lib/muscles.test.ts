import { describe, expect, it } from "vitest";
import { muscleStatus, musclesOf, phaseOf, planFromHistory } from "./muscles";

describe("muscles", () => {
  it("maps exercises, specific patterns first", () => {
    expect(musclesOf("Lying Leg Curl (Machine)")).toEqual({ hamstrings: 1 });
    expect(musclesOf("Bench dip")).toEqual({ arms: 1 });
    expect(musclesOf("Superset: Bench press + One-arm DB row")).toMatchObject({ chest: 1, back: 1 });
    expect(musclesOf("Squat (Barbell)")).toMatchObject({ quads: 1, glutes: 0.5 });
  });
  it("knows the block", () => {
    expect(phaseOf("2026-11-29")).toMatchObject({ key: "base", week: 5, weeks: 15, season: { week: 5, weeks: 26, block: 1 } });
    expect(phaseOf("2027-03-01").key).toBe("specific");
    expect(phaseOf("2027-04-10").key).toBe("taper");
  });
  it("plans from history: recovering and under-target muscles", () => {
    const sessions = [{ date: "2026-11-29", exercises: [{ name: "Bench press", sets: 3 }, { name: "Pull up", sets: 3 }] }];
    const st = muscleStatus(sessions, "2026-11-30", phaseOf("2026-11-30"));
    expect(st.find((m) => m.key === "chest")!.state).toBe("recovering");
    expect(st.find((m) => m.key === "quads")!.state).toBe("low");
    const p = planFromHistory(["Back squat", "Incline DB press"], st, { where: "left knee", date: "2026-11-29" });
    expect(p.notes["Back squat"]).toMatch(/left knee/);
    expect(p.notes["Incline DB press"]).toMatch(/48 h/);
    expect(p.lines[0]).toMatch(/quads/);
  });
});
