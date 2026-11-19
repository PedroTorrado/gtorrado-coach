import { describe, expect, it } from "vitest";
import { dedupeStrength } from "./garmin";

describe("dedupeStrength", () => {
  it("keeps the Hevy upload when the watch recorded the same session", () => {
    const list = [
      { id: 2, type: "strength_training", name: "Strength", start_local: "2026-11-17 19:25:16", avg_hr: 111 },
      { id: 1, type: "strength_training", name: "Upper + Core", start_local: "2026-11-17 19:23:07", description: "🏋️ Upper\n— synced by hevy2garmin" },
      { id: 3, type: "running", name: "Tempo", start_local: "2026-11-18 08:05:52" },
    ];
    const out = dedupeStrength(list);
    expect(out.map((a) => a.id)).toEqual([1, 3]);
    expect(out[0].avg_hr).toBe(111);
    expect(out[0].merged_from).toBe(2);
  });
  it("leaves separate sessions alone", () => {
    const list = [
      { id: 1, type: "strength_training", start_local: "2026-11-17 19:23:07" },
      { id: 2, type: "strength_training", start_local: "2026-11-18 19:44:16" },
    ];
    expect(dedupeStrength(list).map((a) => a.id)).toEqual([1, 2]);
  });
});
