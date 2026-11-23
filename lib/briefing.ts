/** Morning briefing: Haiku drafts it; Sonnet only when something is flagged. */
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { MODELS } from "./env";
import { aiEnabled, anthropic, cheapText, logUsage } from "./llm";
import { plainBriefing } from "./briefing-plain";
import { londonDate } from "./dates";
import { pushAll } from "./push";
import { getToday, todayAsText } from "./today";

const SYSTEM = `You write GT's morning training briefing, read as a phone notification and at the top of the app's Today screen.
Write 2-3 short lines, plain text, no greeting, no emoji, no markdown. Line 1: how recovered GT looks (sleep, HRV vs baseline, resting HR), in plain words with the key numbers. Line 2: today's session(s) with the key paces. Line 3 only if needed: the one thing to act on (a flag, fuelling for the session).
Rules: Garmin readiness is often low only because of recovery time, so don't alarm on the score alone. Runna sessions are fixed unless GT is ill or injured. Never suggest nuts (allergy). Not medical advice; mention seeing a professional only for red signs.`;

export async function makeBriefing(force = false) {
  const date = londonDate();
  const existing = await db().select().from(schema.briefings).where(eq(schema.briefings.date, date));
  if (existing[0]?.pushedAt && !force) return { skipped: "already sent today" };

  const today = await getToday(date);
  const context = todayAsText(today);
  const flagged = today.flags.some((f) => f.level !== "info");
  let text: string;
  let model: string = MODELS.cheap;
  if (!aiEnabled()) {
    model = "rules";
    text = plainBriefing(today);
  } else if (!flagged) {
    text = await cheapText("briefing", SYSTEM, context, 400);
  } else {
    model = MODELS.chat;
    const r = await anthropic().messages.create({
      model: MODELS.chat, max_tokens: 1500, output_config: { effort: "low" }, system: SYSTEM,
      messages: [{ role: "user", content: `${context}\n\nSomething is flagged today: weigh it carefully and say what to change, if anything.` }],
    });
    await logUsage("briefing", MODELS.chat, r.usage);
    text = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
  }

  const row = { date, text, flags: today.flags.map((f) => f.text), model, pushedAt: null as Date | null };
  await db().insert(schema.briefings).values(row).onConflictDoUpdate({ target: schema.briefings.date, set: row });
  const [title, ...rest] = text.split("\n").filter(Boolean);
  const sent = await pushAll({ title: title.slice(0, 80), body: rest.join(" ").slice(0, 220) || " ", url: "/" });
  await db().update(schema.briefings).set({ pushedAt: new Date() }).where(eq(schema.briefings.date, date));
  return { date, model, flags: row.flags.length, sent };
}
