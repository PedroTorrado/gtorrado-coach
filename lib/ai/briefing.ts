/** Phase 5 only (AI_ENABLED=true): Haiku drafts the briefing; Sonnet only when something is flagged. Never called while the flag is off. */
import { MODELS } from "../env";
import { anthropic, cheapText, logUsage } from "./llm";
import { todayAsText, type TodayData } from "../today";

const SYSTEM = `You write GT's morning training briefing, read at the top of the app's Today screen.
Write 2-3 short lines, plain text, no greeting, no emoji, no markdown. Line 1: how recovered GT looks (sleep, HRV vs baseline, resting HR), in plain words with the key numbers. Line 2: today's session(s) with the key paces. Line 3 only if needed: the one thing to act on (a flag, fuelling for the session).
Rules: quote numbers only from the context. Garmin readiness is often low only because of recovery time, so don't alarm on the score alone. Runna sessions are fixed unless GT is ill or injured. Never suggest nuts (allergy). Not medical advice; mention seeing a professional only for red signs.`;

export async function aiBriefing(today: TodayData): Promise<{ text: string; model: string }> {
  const context = todayAsText(today);
  if (!today.flags.some((f) => f.level !== "info")) return { text: await cheapText("briefing", SYSTEM, context, 400), model: MODELS.cheap };
  const r = await anthropic().messages.create({
    model: MODELS.chat, max_tokens: 1500, output_config: { effort: "low" }, system: SYSTEM,
    messages: [{ role: "user", content: `${context}\n\nSomething is flagged today: weigh it carefully and say what to change, if anything.` }],
  });
  await logUsage("briefing", MODELS.chat, r.usage);
  return { text: r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim(), model: MODELS.chat };
}
