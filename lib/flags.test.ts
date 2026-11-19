import { describe, expect, it } from "vitest";
import { computeFlags } from "./flags";
import type { DaySummary } from "./garmin";

const day = (date: string, hrv: number, rhr: number, extra: Partial<DaySummary> = {}): DaySummary => ({
  date, hrv: { last_night_avg_ms: hrv, baseline_low_ms: 45, status: "BALANCED" }, daily: { resting_hr: rhr }, sleep: { total_h: 7 }, ...extra,
});
const base = Array.from({ length: 28 }, (_, i) => day(`2026-10-${String(i + 1).padStart(2, "0")}`, 57, 52));

describe("computeFlags", () => {
  it("is quiet on a normal day", () => {
    expect(computeFlags([...base, day("a", 57, 52), day("b", 58, 52), day("c", 56, 53)], { quality: true, strength: "Lower" })).toEqual([]);
  });
  it("flags 3 days of low HRV and suggests backing off", () => {
    const f = computeFlags([...base, day("a", 40, 52), day("b", 41, 52), day("c", 39, 52)], { quality: true, strength: "Full body" });
    expect(f.map((x) => x.code)).toEqual(["recovery-3d", "swap-quality", "back-off-strength"]);
  });
  it("flags 3 days of raised resting HR", () => {
    const f = computeFlags([...base, day("a", 57, 56), day("b", 57, 57), day("c", 57, 56)], { quality: false, strength: null });
    expect(f.map((x) => x.code)).toEqual(["recovery-3d"]);
    expect(f[0].text).toContain("resting HR ≥55");
  });
  it("does not flag 2 bad days", () => {
    expect(computeFlags([...base, day("a", 57, 52), day("b", 40, 52), day("c", 40, 52)], { quality: true, strength: null })).toEqual([]);
  });
  it("explains a readiness score dragged down by recovery time only", () => {
    const t = day("c", 57, 52, { training_readiness: { score: 38, recovery_factor_pct: 30, hrv_factor_pct: 100, sleep_factor_pct: 70 } });
    expect(computeFlags([...base, t], { quality: false, strength: null }).map((x) => x.code)).toEqual(["readiness-recovery-only"]);
  });
  it("flags a short night", () => {
    const t = day("c", 57, 52, { sleep: { total_h: 5.2 } });
    expect(computeFlags([t], { quality: false, strength: null })[0].text).toBe("Short night: 5.2 h of sleep.");
  });
});
