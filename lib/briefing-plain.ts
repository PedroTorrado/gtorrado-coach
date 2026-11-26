import { range } from "@/lib/nutrition";
/** The morning briefing without Claude: built from the same numbers by fixed rules. Used when no ANTHROPIC_API_KEY is set. */
import type { TodayData } from "./today";

function trend(now: number | null, avg: number | null, unit: string, higherIsBetter: boolean): string {
  if (now === null) return "";
  if (avg === null) return `${now}${unit}`;
  const diff = Math.round((now - avg) * 10) / 10;
  const close = Math.abs(diff) < (unit === " ms" ? 3 : 2);
  const word = close ? "normal" : (diff > 0) === higherIsBetter ? "better than usual" : "worse than usual";
  return `${now}${unit} (${word})`;
}

export function plainBriefing(t: TodayData): string {
  const r = t.readiness;
  const lines: string[] = [];
  if (r) {
    const parts = [
      r.sleepH !== null ? `Sleep ${r.sleepH} h` : "",
      r.hrv.now !== null ? `HRV ${trend(r.hrv.now, r.hrv.avg28, " ms", true)}` : "",
      r.rhr.now !== null ? `resting HR ${trend(r.rhr.now, r.rhr.avg28, "", false)}` : "",
    ].filter(Boolean);
    lines.push(parts.length ? `${parts.join(", ")}.` : "No sleep or HRV numbers yet: sync your watch.");
  } else {
    lines.push("No Garmin data for today yet: sync your watch.");
  }
  const sessions = [
    ...t.runs.map((x) => `${x.title}${x.summary ? `: ${x.summary}` : ""}${x.completed ? " (done)" : ""}`),
    ...t.strength.map((s) => s.title),
  ];
  lines.push(sessions.length ? `Today: ${sessions.join(". ")}.` : "Rest day: no run or gym planned.");
  const act = t.flags.find((f) => f.level !== "info");
  lines.push(act ? act.text : `${t.nutrition.label}: carbs ${range(t.nutrition.carbsG)} g, protein ${t.nutrition.proteinG.join("-")} g.`);
  return lines.join("\n");
}
