import { expect, it } from "vitest";
import { costUsd } from "./llm";

it("prices Sonnet and Haiku calls including cache reads and writes", () => {
  expect(costUsd("claude-sonnet-5-5", { input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(2);
  expect(costUsd("claude-sonnet-5-5", { input_tokens: 0, output_tokens: 1_000_000 })).toBeCloseTo(10);
  expect(costUsd("claude-sonnet-5-5", { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(0.1);
  expect(costUsd("claude-sonnet-5-5", { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1_000_000,
    cache_creation: { ephemeral_1h_input_tokens: 1_000_000, ephemeral_5m_input_tokens: 0 } })).toBeCloseTo(4);
  expect(costUsd("claude-haiku-5-5", { input_tokens: 10_000, output_tokens: 500 })).toBeCloseTo(0.00125);
});
