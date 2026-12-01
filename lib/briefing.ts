/**
 * Morning briefing, stored for Today. Written by the coach engine. With AI_ENABLED=true (Phase 5) Claude drafts it instead.
 * No push: GT asked for no notifications (1 Dec 2026), so the briefing is read when the app opens.
 */
import { db, schema } from "@/db";
import { aiEnabled } from "./ai/flag";
import { plainBriefing } from "./briefing-plain";
import { londonDate } from "./dates";
import { getToday } from "./today";

export async function makeBriefing(_force = false) {
  const date = londonDate();
  const today = await getToday(date);
  let text = plainBriefing(today), model = "rules";
  if (aiEnabled()) {
    // Loaded only when switched on, so the SDK isn't even imported otherwise.
    const { aiBriefing } = await import("./ai/briefing");
    ({ text, model } = await aiBriefing(today));
  }
  const row = { date, text, flags: today.flags.map((f) => f.text), model, pushedAt: null as Date | null };
  await db().insert(schema.briefings).values(row).onConflictDoUpdate({ target: schema.briefings.date, set: row });
  return { date, model, flags: row.flags.length };
}
