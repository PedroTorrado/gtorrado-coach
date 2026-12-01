/** The morning briefing from the coach engine (no LLM): the headline, the top recovery finding, the day's sessions and fuel. */
import { range } from "@/lib/nutrition";
import { render } from "./coach/engine";
import { recoveryGood } from "./coach/templates";
import type { TodayData } from "./today";

export function plainBriefing(t: Pick<TodayData, "call" | "findings" | "metrics" | "context" | "runs" | "strength" | "nutrition">): string {
  const lines: string[] = [t.call.text];
  const top = t.findings.find((f) => f.area === "recovery" || f.area === "run");
  lines.push(top?.text ?? render(recoveryGood, t.metrics, t.context) ?? "No sleep or HRV numbers yet: sync your watch.");
  const sessions = [
    ...t.runs.map((x) => `${x.title}${x.completed ? " (done)" : ""}`),
    ...t.strength.map((s) => s.title),
  ];
  lines.push(sessions.length ? `Today: ${sessions.join(" · ")}. ${t.nutrition.label}: ${range(t.nutrition.carbsG)} g carbs.` : `Rest day. ${t.nutrition.label}: ${range(t.nutrition.carbsG)} g carbs.`);
  return lines.join("\n");
}
