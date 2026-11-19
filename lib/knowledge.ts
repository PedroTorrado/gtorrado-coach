import { readFile } from "node:fs/promises";
import path from "node:path";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

export const DOCS = [
  { slug: "london-2027-runna-plan", title: "London 2027 Runna plan" },
  { slug: "strength-and-recovery-plan", title: "Strength and recovery plan" },
  { slug: "nutrition-plan", title: "Nutrition plan" },
  { slug: "nutrition-log", title: "Nutrition log" },
  { slug: "season-checklist", title: "Season checklist" },
] as const;

async function fromDisk(slug: string): Promise<string | null> {
  try {
    return await readFile(path.join(process.cwd(), "knowledge", `${slug}.md`), "utf8");
  } catch {
    return null;
  }
}

export async function readDoc(slug: string): Promise<string | null> {
  const rows = await db().select().from(schema.knowledgeDocs).where(eq(schema.knowledgeDocs.slug, slug));
  return rows[0]?.content ?? (await fromDisk(slug));
}

/** All docs, DB copy first, file fallback. Stable order so the cached system prompt stays byte-identical. */
export async function allDocs(): Promise<{ slug: string; title: string; content: string }[]> {
  const rows = await db().select().from(schema.knowledgeDocs).orderBy(asc(schema.knowledgeDocs.slug));
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const out = [];
  for (const d of DOCS) {
    const content = bySlug.get(d.slug)?.content ?? (await fromDisk(d.slug));
    if (content) out.push({ slug: d.slug, title: d.title, content });
  }
  return out;
}

/** Load /knowledge/*.md into the DB. Keeps the previous version in knowledge_versions. */
export async function seedFromDisk(): Promise<string[]> {
  const loaded: string[] = [];
  for (const d of DOCS) {
    const content = await fromDisk(d.slug);
    if (!content) continue;
    const prev = await db().select().from(schema.knowledgeDocs).where(eq(schema.knowledgeDocs.slug, d.slug));
    if (prev[0]?.content === content) continue;
    if (prev[0]) await db().insert(schema.knowledgeVersions).values({ slug: d.slug, content: prev[0].content, note: "replaced by file reload" });
    const row = { slug: d.slug, title: d.title, content, source: content.includes("> SEED") ? "seed" : "upload", updatedAt: new Date() };
    await db().insert(schema.knowledgeDocs).values(row).onConflictDoUpdate({ target: schema.knowledgeDocs.slug, set: row });
    loaded.push(d.slug);
  }
  return loaded;
}
