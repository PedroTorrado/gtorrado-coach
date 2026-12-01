/**
 * The paid-AI switch (Phase 5). Off unless AI_ENABLED=true AND an ANTHROPIC_API_KEY is set: a key on its own switches
 * nothing on. While off, the app makes zero LLM calls: the coach engine (lib/coach) writes every message.
 * This file imports no SDK, so anything can ask the question for free.
 */
export function aiEnabled(): boolean {
  return process.env.AI_ENABLED?.trim().toLowerCase() === "true" && Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}
