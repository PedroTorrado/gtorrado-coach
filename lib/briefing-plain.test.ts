import { describe, expect, it } from "vitest";
import { computeMetrics } from "./metrics";
import { DEFAULT_TARGETS } from "./targets";
import { DEMO_TODAY, demoDays, demoPrediction, demoRuns } from "./demo/fixtures";
import { headline, said } from "./coach/rules";
import type { PlanContext } from "./coach/engine";
import { plainBriefing } from "./briefing-plain";
import { targets } from "./nutrition";

const m = computeMetrics({ date: DEMO_TODAY, targets: DEFAULT_TARGETS, days: demoDays(), acts: demoRuns(), weights: [], prediction: demoPrediction() });
const context: PlanContext = { date: DEMO_TODAY, hour: 7, run: { title: "800m Repeats", kind: "intervals", km: 11.2, easyPaceLimit: null, done: false }, tomorrowRun: null, gym: { title: "Strength B", done: false }, tomorrowGym: null, recoveryWeek: false };

describe("plainBriefing", () => {
  it("leads with the headline, then recovery, then the day's sessions and carbs", () => {
    const findings = said(m, context);
    const text = plainBriefing({ call: headline(m, context, findings), findings, metrics: m, context,
      runs: [{ title: "800m Repeats", completed: false }] as never, strength: [{ title: "Strength B", description: null }], nutrition: targets("quality", 75) });
    const lines = text.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/800m Repeats/);
    expect(lines[1]).toMatch(/7\.0 h|Sleep|sleep/);
    expect(lines[2]).toBe("Today: 800m Repeats · Strength B. Quality day: 525 g carbs.");
  });
});
