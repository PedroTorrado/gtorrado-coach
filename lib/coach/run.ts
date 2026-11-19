/**
 * One coach turn: append the user's message (with the app's <context> block), run the tool loop
 * on Sonnet, store every message exactly as sent/returned so the history replays unchanged.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { asc, eq, sql as dsql } from "drizzle-orm";
import { db, schema } from "@/db";
import { MODELS } from "@/lib/env";
import { anthropic, logUsage } from "@/lib/llm";
import { getToday, todayAsText } from "@/lib/today";
import { systemPrompt } from "./prompt";
import { recentNotes, runTool, TOOLS } from "./tools";

type Msg = Anthropic.Beta.BetaMessageParam;
const MAX_STEPS = 8;

export type TurnResult = { text: string; choices: string[] };

/** "[[choices: A | B]]" at the end of a reply → buttons. */
export function splitChoices(text: string): { text: string; choices: string[] } {
  const m = text.match(/\[\[choices:\s*([^\]]+)\]\]\s*$/);
  if (!m) return { text: text.trim(), choices: [] };
  return {
    text: text.slice(0, m.index).trim(),
    choices: m[1].split("|").map((s) => s.trim()).filter(Boolean).slice(0, 5),
  };
}

async function contextBlock(tab: string | null): Promise<string> {
  const [today, notes] = await Promise.all([getToday(), recentNotes(30)]);
  const notesText = notes.length
    ? notes.map((n) => `- ${n.createdAt.toISOString().slice(0, 10)} [${n.category ?? "note"}] ${n.note}`).join("\n")
    : "(none yet)";
  return `<context>\n${todayAsText(today)}\nGT opened the coach from the ${tab ?? "coach"} tab.\nSaved coach notes (newest first):\n${notesText}\n</context>`;
}

export async function newConversation(kind = "chat"): Promise<number> {
  const [c] = await db().insert(schema.conversations).values({ kind }).returning();
  return c.id;
}

export async function runTurn(conversationId: number, userText: string, tab: string | null): Promise<TurnResult> {
  const d = db();
  const history = await d.select().from(schema.messages)
    .where(eq(schema.messages.conversationId, conversationId)).orderBy(asc(schema.messages.id));
  const messages: Msg[] = history.map((m) => ({ role: m.role, content: m.content }) as Msg);

  const save = async (msg: Msg, display: string | null) => {
    messages.push(msg);
    await d.insert(schema.messages).values({ conversationId, role: msg.role, content: msg.content, display });
  };

  await save({ role: "user", content: [{ type: "text", text: `${await contextBlock(tab)}\n\n${userText}` }] }, userText);
  if (!history.length) {
    await d.update(schema.conversations).set({ title: userText.slice(0, 80) }).where(eq(schema.conversations.id, conversationId));
  }

  const system = await systemPrompt();
  let finalText = "";

  for (let step = 0; step < MAX_STEPS; step++) {
    const r = await anthropic().beta.messages.create({
      model: MODELS.chat,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      // Stable prefix (tools + rules + docs) cached for an hour; the conversation itself rides the auto cache.
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral", ttl: "1h" } }],
      cache_control: { type: "ephemeral" },
      tools: TOOLS,
      messages,
    });
    await logUsage("chat", MODELS.chat, r.usage);

    // Keep every block (thinking included) exactly as returned.
    const content = r.content as unknown as Anthropic.Beta.BetaContentBlockParam[];
    const text = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();

    if (r.stop_reason === "refusal") {
      await save({ role: "assistant", content }, text || null);
      finalText = text || "I can't help with that one. Could you rephrase it?";
      break;
    }
    if (r.stop_reason === "pause_turn") { await save({ role: "assistant", content }, null); continue; }

    const toolUses = r.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (!toolUses.length) {
      await save({ role: "assistant", content }, text);
      finalText = text;
      break;
    }
    await save({ role: "assistant", content }, null);
    const results = await Promise.all(toolUses.map(async (t): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
      try {
        const out = await runTool(t.name, t.input as Record<string, unknown>);
        return { type: "tool_result", tool_use_id: t.id, content: JSON.stringify(out).slice(0, 60_000) };
      } catch (e) {
        return { type: "tool_result", tool_use_id: t.id, is_error: true, content: String(e instanceof Error ? e.message : e) };
      }
    }));
    await save({ role: "user", content: results }, null);
    if (step === MAX_STEPS - 1) finalText = text || "That took more digging than I can do in one go. Ask me to continue.";
  }

  await d.update(schema.conversations).set({ updatedAt: dsql`now()` }).where(eq(schema.conversations.id, conversationId));
  return splitChoices(finalText);
}
