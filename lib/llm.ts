import Anthropic from "@anthropic-ai/sdk";
import { gte, sql as dsql } from "drizzle-orm";
import { db, schema } from "@/db";
import { MODELS } from "./env";

/** Claude is optional: without ANTHROPIC_API_KEY the chat shows "coming soon" and the briefing is built by rules. */
export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

let client: Anthropic | null = null;
export function anthropic(): Anthropic {
  client ??= new Anthropic(); // ANTHROPIC_API_KEY from env
  return client;
}

/** USD per million tokens (Anthropic list prices, Nov 2026). Cache writes: 5-min 1.25×, 1-hour 2× input. */
export const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  [MODELS.chat]: { input: 2, output: 10, cacheRead: 0.1 },
  [MODELS.cheap]: { input: 0.1, output: 0.5, cacheRead: 0.01 },
};

type UsageLike = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number } | null;
};

export function costUsd(model: string, u: UsageLike): number {
  const p = PRICES[model] ?? PRICES[MODELS.chat];
  const w1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const w5m = u.cache_creation?.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens ?? 0) - w1h);
  const usd = u.input_tokens * p.input + u.output_tokens * p.output + (u.cache_read_input_tokens ?? 0) * p.cacheRead
    + w5m * p.input * 1.25 + w1h * p.input * 2;
  return usd / 1e6;
}

export async function logUsage(purpose: string, model: string, u: UsageLike) {
  await db().insert(schema.llmCalls).values({
    purpose, model,
    inputTokens: u.input_tokens, outputTokens: u.output_tokens,
    cacheReadTokens: u.cache_read_input_tokens ?? 0, cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    costUsd: costUsd(model, u),
  });
}

/** Month-to-date spend and a straight-line projection for the month. */
export async function monthCost() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const rows = await db().select({
    purpose: schema.llmCalls.purpose,
    usd: dsql<number>`sum(${schema.llmCalls.costUsd})::float`,
    calls: dsql<number>`count(*)::int`,
  }).from(schema.llmCalls).where(gte(schema.llmCalls.createdAt, start)).groupBy(schema.llmCalls.purpose);
  const total = rows.reduce((a, r) => a + r.usd, 0);
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const elapsed = Math.max(1, (now.getTime() - start.getTime()) / 86_400_000);
  return { total, projected: (total / elapsed) * daysInMonth, byPurpose: rows };
}

/** A single cheap call (Haiku) returning text. */
export async function cheapText(purpose: string, system: string, prompt: string, maxTokens = 1024): Promise<string> {
  const r = await anthropic().messages.create({
    model: MODELS.cheap,
    max_tokens: maxTokens,
    output_config: { effort: "low" },
    system,
    messages: [{ role: "user", content: prompt }],
  });
  await logUsage(purpose, MODELS.cheap, r.usage);
  if (r.stop_reason === "refusal") throw new Error("Model declined");
  return r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
}
