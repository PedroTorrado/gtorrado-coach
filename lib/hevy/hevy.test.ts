import { describe, expect, it } from "vitest";
import { defaultSession, toExercise } from "../strength-templates";
import { copyText, gymRows, hevySets } from "./format";
import { hevyNames, resolveHevyName } from "./names";
import { plannedVsDone } from "./match";

const lower = defaultSession("lower").items.map((i) => toExercise(i, []));
const full = defaultSession("full").items.map((i) => toExercise(i, []));
const upper = defaultSession("upper").items.map((i) => toExercise(i, []));

describe("Hevy names", () => {
  it("GT's mapping wins, then the name logged, then the library", () => {
    expect(resolveHevyName("Back squat", { "back squat": "Squat (Smith Machine)" }).name).toBe("Squat (Smith Machine)");
    expect(resolveHevyName("DB step-ups", {}, ["Step Up (Dumbbell)"]).name).toBe("Step Up (Dumbbell)");
    expect(resolveHevyName("Back squat").name).toBe("Squat (Barbell)");
    expect(resolveHevyName("One-arm DB row").name).toBe("Dumbbell Row");
  });
  it("a different exercise logged under a loose pattern is not taken", () => {
    expect(resolveHevyName("One-arm DB row", {}, ["Seated Row (Machine)"]).name).toBe("Dumbbell Row");
    expect(resolveHevyName("Preacher curl (barbell)", {}, ["Bicep Curl (Cable)"]).name).toBe("Preacher Curl (Barbell)");
  });
  it("a logged name that is another plan lift's Hevy title is not taken", () => {
    // "Bench Press (Barbell)" is the bench, so it can't stand in for the incline DB press.
    expect(resolveHevyName("Incline DB press", {}, ["Bench Press (Barbell)"]).name).toBe("Incline Bench Press (Dumbbell)");
  });
});

describe("Hevy format", () => {
  it("sets × reps × kg, dumbbells as the pair total except the one-arm row", () => {
    expect(hevySets("3x5 @ 82.5", "barbell")).toBe("3 × 5 × 82.5 kg");
    expect(hevySets("3x6-8 @ 52-56 total", "db-pair")).toBe("3 × 6–8 × 52–56 kg total");
    expect(hevySets("8/arm", "db-one", 3)).toBe("3 × 8/arm");
    expect(hevySets("1x4-5 @ 85 + 2x6 @ 80", "barbell")).toBe("1 × 4–5 × 85 kg + 2 × 6 × 80 kg");
    expect(hevySets("3x20s/side", "time")).toBe("3 × 20 s/side");
    expect(hevySets("to 1 short of failure", "body", 3)).toBe("3 sets, stop 1 short of failure");
  });
  it("supersets stay grouped, in plan order, under Hevy names", () => {
    const rows = gymRows(full, hevyNames(full));
    expect(rows.map((r) => r.lines.map((l) => l.hevy))).toEqual([
      ["Hip Abduction (Machine)"], ["Hip Thrust (Machine)"], ["Lying Leg Curl (Machine)"],
      ["Bench Press (Barbell)", "Dumbbell Row"], ["Pull Up", "Back Extension (Hyperextension)"],
    ]);
    expect(rows[3].group).toBe("superset");
    expect(rows[3].lines[1].sets).toBe("3 × 8/arm");
    expect(rows[1].lines[0].sets).toBe("4 × 8 × 100 kg");
    expect(rows[0].lines[0].sets).toBe("1 × 15");
  });
  it("copy as text: one line each, supersets indented", () => {
    const rows = gymRows(upper, hevyNames(upper));
    const t = copyText("Upper + Core", "Wed 2 Dec", rows);
    expect(t).toMatch(/^Incline Bench Press \(Dumbbell\): 3 × 6–8 × 52–56 kg total$/m);
    expect(t).toMatch(/Superset \(core\)\n {2}Hanging Leg Raise: 3 × 8–12\n {2}Crunch \(Machine\): 3 × 10–12/);
  });
});

describe("planned vs logged (Mon 30 Nov, Lower)", () => {
  const rows = gymRows(lower, hevyNames(lower, {}, ["Squat (Barbell)", "Dumbbell Step Up", "Seated Calf Raise", "Pogo Hops"]));
  const logged = [
    { name: "Warm Up", sets: ["5 min"] },
    { name: "Pogo Hops", sets: ["10", "10", "10"] },
    { name: "Single Leg Press (Machine)", sets: ["60 kg × 10", "60 kg × 10", "60 kg × 10"] },
    { name: "Dumbbell Step Up", sets: ["32 kg × 16", "32 kg × 16", "32 kg × 16"] },
    { name: "Seated Calf Raise", sets: ["50 kg × 10", "50 kg × 10", "50 kg × 10"] },
    { name: "Copenhagen Plank", sets: ["20s", "20s", "20s"] },
  ];
  const v = plannedVsDone(rows, logged);
  it("finds the squat → single-leg press swap", () => {
    expect(v.swap).toEqual({ planned: "Back squat", done: "Single Leg Press (Machine)" });
    const sq = v.rows.find((r) => r.hevy === "Squat (Barbell)")!;
    expect(sq.status).toBe("swapped");
    expect(sq.planned).toBe("3 × 5 × 82.5 kg");
    expect(sq.instead?.name).toBe("Single Leg Press (Machine)");
  });
  it("everything else matches, bounding is missed, nothing is extra", () => {
    const by = Object.fromEntries(v.rows.map((r) => [r.hevy, r.status]));
    expect(by).toMatchObject({ "Pogo Hops": "done", "Dumbbell Step Up": "done", "Seated Calf Raise": "done", "Copenhagen Plank": "done", "Warm Up": "done", Bounding: "missed" });
    expect(v.rows.some((r) => r.status === "extra")).toBe(false);
    expect(`${v.doneCount}/${v.plannedCount}`).toBe("5/7");
  });
});
