import { describe, expect, it } from "vitest";
import { todayCall } from "./today-call";

const base = { runs: [], strength: [], flags: [], todaysActivities: [], nutrition: { type: "easy", label: "Easy day", carbsG: [375, 375], proteinG: [130, 150], proteinHits: 4 } } as never;
const run = (kind: string, extra = {}) => ({ title: "10km Easy Run", kind, summary: "", distanceKm: 10, easyPaceLimit: "4:55", completed: false, actual: null, segments: [], ...extra });

describe("today's call", () => {
  it("keeps an easy day easy", () => {
    const c = todayCall({ ...(base as object), runs: [run("easy")] } as never);
    expect(c.tone).toBe("go");
    expect(c.run).toBe("10 km easy, no faster than 4:55/km.");
    expect(c.fuel).toBe("Easy day: 375 g carbs, 130-150 g protein.");
  });
  it("softens a key session when recovery is down", () => {
    const c = todayCall({ ...(base as object), runs: [run("intervals", { title: "Broken Miles" })], flags: [{ level: "warn", code: "recovery-3d", text: "" }] } as never);
    expect(c.tone).toBe("easy");
    expect(c.run).toMatch(/swap it for easy/);
  });
  it("says when the day's work is done", () => {
    const c = todayCall({ ...(base as object), runs: [run("easy", { completed: true })], strength: [{ title: "Lower", description: null }], todaysActivities: [{ type: "strength_training" }] } as never);
    expect(c.headline).toMatch(/done/);
    expect(c.gym).toBe("Done: Lower.");
  });
});
