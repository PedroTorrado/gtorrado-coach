/** Rules from the plan that turn the last few days of Garmin data into flags for Today and the briefing. */
import type { DaySummary } from "./garmin";

export type Flag = { level: "info" | "warn" | "stop"; text: string; code: string };

const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** days: oldest → newest, the last element is today (last night's sleep/HRV live on today's row). */
export function computeFlags(days: DaySummary[], today: { quality: boolean; strength: string | null }): Flag[] {
  const flags: Flag[] = [];
  if (!days.length) return flags;
  const t = days[days.length - 1];
  const last3 = days.slice(-3);
  const prior28 = days.slice(-31, -3);

  const hrvLow = last3.length === 3 && last3.every((d) => {
    const v = n(d.hrv?.last_night_avg_ms), lo = n(d.hrv?.baseline_low_ms);
    return (v !== null && lo !== null && v < lo) || ["LOW", "UNBALANCED", "POOR"].includes(String(d.hrv?.status ?? ""));
  });
  const rhrBase = avg(prior28.map((d) => n(d.daily?.resting_hr)));
  const rhrHigh = rhrBase !== null && last3.length === 3 && last3.every((d) => {
    const v = n(d.daily?.resting_hr);
    return v !== null && v >= rhrBase + 3;
  });

  if (hrvLow || rhrHigh) {
    const what = [hrvLow && "HRV below baseline", rhrHigh && `resting HR ≥${Math.round(rhrBase! + 3)}`].filter(Boolean).join(" and ");
    flags.push({ level: "warn", code: "recovery-3d", text: `${what} for 3 days.` });
    if (today.quality) flags.push({ level: "warn", code: "swap-quality", text: "Consider swapping today's quality session for easy, or ask the coach." });
    if (today.strength) flags.push({ level: "warn", code: "back-off-strength", text: "Back off strength: drop the next Full body to upper + leg curl." });
  }

  const sleepH = n(t.sleep?.total_h);
  if (sleepH !== null && sleepH < 6) flags.push({ level: "info", code: "short-sleep", text: `Short night: ${sleepH.toFixed(1)} h of sleep.` });

  const r = t.training_readiness ?? {};
  const score = n(r.score), recov = n(r.recovery_factor_pct), hrvF = n(r.hrv_factor_pct), sleepF = n(r.sleep_factor_pct);
  if (score !== null && score < 50 && recov !== null && recov < 60 && (hrvF ?? 100) >= 80 && (sleepF ?? 100) >= 50) {
    flags.push({ level: "info", code: "readiness-recovery-only", text: `Readiness ${score} is low mainly from recovery time; HRV is fine. Per your notes, don't over-react to the score.` });
  }
  return flags;
}
