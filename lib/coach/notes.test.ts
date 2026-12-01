import { describe, expect, it } from "vitest";
import { answerNote, painAnswer } from "./notes";
import { BANNED, judgeSwap, PLAN_EXERCISES } from "./substitutions";
import { words } from "./engine";

describe("30 Nov: swapped back squat for single-leg leg press", () => {
  const a = answerNote({ kind: "swap", planned: "Back squat", done: "Single Leg Press (Machine)", text: "Swapped back squats for single leg leg press, was that right?" });
  it("answers the swap, not the pain script", () => {
    expect(a.reply).not.toMatch(/physio|pain/i);
    expect(a.reply).toMatch(/partial/);
    expect(a.reply).toMatch(/heavy/);
    expect(a.reply).toMatch(/hack squat, then heavy leg press/i);
  });
  it("offers to keep the squat as the heavy slot and move single-leg press to an accessory", () => {
    expect(a.proposal?.title).toMatch(/Back squat returns/);
    expect(a.proposal?.payload).toMatchObject({ kind: "add-accessory", exercise: "Single-leg leg press", keep: "Back squat" });
    expect(a.proposal?.body).toMatch(/Strength B/);
  });
});

describe("swap verdicts", () => {
  it("hack squat and heavy leg press are good swaps for the squat", () => {
    expect(judgeSwap("Back squat", "Hack Squat (Machine)").verdict).toBe("good");
    expect(judgeSwap("Back squat", "Leg Press (Machine)").verdict).toBe("good");
  });
  it("flags exercises on GT's no list", () => {
    expect(judgeSwap("Hip thrust", "Romanian Deadlift (Barbell)").verdict).toBe("banned");
    expect(judgeSwap("Lying leg curl", "Ab Wheel").verdict).toBe("banned");
  });
  it("Bulgarian split squats are allowed now, but treated as one GT is still learning", () => {
    const j = judgeSwap("Step-ups", "Bulgarian Split Squat");
    expect(j.verdict).not.toBe("banned");
    expect(j.text).toMatch(/still learning.*light/);
  });
  it("never suggests a banned exercise as a substitute", () => {
    for (const p of PLAN_EXERCISES) for (const s of [...p.good, ...p.partial]) {
      for (const b of BANNED) expect(b.match.test(s.name), `${p.name} -> ${s.name}`).toBe(false);
    }
  });
  it("unknown planned exercises are kept for the check-in", () => {
    expect(judgeSwap("Turkish get-up", "Kettlebell swing").verdict).toBe("unknown");
  });
  it("keeps swap replies short", () => {
    for (const p of PLAN_EXERCISES) for (const s of [...p.good, ...p.partial]) {
      expect(words(judgeSwap(p.name, s.name).text), `${p.name} -> ${s.name}`).toBeLessThanOrEqual(45);
    }
  });
});

describe("pain protocol", () => {
  it("pain that changes how you run means stop and physio", () => {
    expect(painAnswer("Knee", 3, true)).toMatchObject({ severity: "stop" });
    expect(painAnswer("Knee", 3, true).reply).toMatch(/physio/);
  });
  it("moderate pain backs off training", () => {
    expect(painAnswer("Achilles", 4, false).severity).toBe("warning");
    expect(painAnswer("Shoulder", 4, false).reply).toMatch(/upper \+ leg curl/);
  });
  it("a small niggle is watched", () => expect(painAnswer("Hip", 2, false).severity).toBe("watch"));
  it("ankle pain mentions the Bupa assessment", () => expect(painAnswer("Ankle", 2, false).reply).toMatch(/Bupa/));
  it("'None' gets no pain script", () => expect(answerNote({ kind: "pain", area: "Other", severity: 0, changesGait: false }).reply).not.toMatch(/physio/));
});

describe("questions and context", () => {
  it("a question is queued for the weekly check-in with any matching FAQ", () => {
    const a = answerNote({ kind: "question", text: "Why no RDLs in my plan?" });
    expect(a.status).toBe("queued");
    expect(a.reply).toMatch(/^Saved for your weekly check-in\. Meanwhile: No deadlifts/);
  });
  it("context about the backpack tags the session", () => {
    const a = answerNote({ kind: "context", text: "Commute with the full backpack, uphill" });
    expect(a.tags).toContain("backpack");
  });
  it("context never gets the pain script", () => {
    expect(answerNote({ kind: "context", text: "back was a bit stiff from the desk" }).reply).not.toMatch(/physio/);
  });
  it("red signs override any chip", () => {
    expect(answerNote({ kind: "context", text: "felt dizzy and had chest pain on the last rep" }).severity).toBe("stop");
  });
});

describe("swap detection from the log", () => {
  it("spots 30 Nov's Lower: no back squat, single-leg press logged", async () => {
    const { detectSwap } = await import("./substitutions");
    const planned = ["Back squat 3x5", "DB step-ups (knee-height box) 3x8/leg", "Seated calf raise 3x10", "Copenhagen plank 3x20s/side"];
    const logged = ["Single Leg Press (Machine)", "Step Up (Dumbbell)", "Seated Calf Raise", "Copenhagen Plank", "Pogo Hops"];
    expect(detectSwap(planned, logged)).toEqual({ planned: "Back squat", done: "Single Leg Press (Machine)" });
  });
  it("finds nothing when the plan was followed", async () => {
    const { detectSwap } = await import("./substitutions");
    expect(detectSwap(["Back squat 3x5", "Seated calf raise"], ["Squat (Barbell)", "Seated Calf Raise"])).toBeNull();
  });
});
