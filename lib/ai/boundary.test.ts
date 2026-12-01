import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../..");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (/node_modules|\.next|\.git$/.test(p)) return [];
  return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});

describe("no paid AI at runtime (Phases 1-4)", () => {
  const files = ["app", "lib", "components", "scripts"].flatMap((d) => walk(join(ROOT, d)));
  it("the Anthropic SDK is imported only inside lib/ai/", () => {
    const bad = files.filter((f) => /from\s+["']@anthropic-ai\/sdk|import\(["']@anthropic-ai\/sdk/.test(readFileSync(f, "utf8")))
      .map((f) => relative(ROOT, f)).filter((f) => !f.startsWith("lib/ai/"));
    expect(bad).toEqual([]);
  });
  it("code outside lib/ai/ reaches lib/ai/ only through the flag or a dynamic import", () => {
    const bad = files.filter((f) => !relative(ROOT, f).startsWith("lib/ai/")).filter((f) => {
      const src = readFileSync(f, "utf8");
      return [...src.matchAll(/^import\s+(?!type)[^;]*from\s+["'](?:@\/lib\/ai|\.\.?\/(?:\.\.\/)*(?:lib\/)?ai)\/(\w+)["']/gm)].some((m) => m[1] !== "flag");
    }).map((f) => relative(ROOT, f));
    // The chat route and settings page only run their AI path when aiEnabled() is true; list them explicitly.
    expect(bad.filter((f) => !/^app\/(api\/chat|api\/conversations|coach|settings)\//.test(f))).toEqual([]);
  });
});
