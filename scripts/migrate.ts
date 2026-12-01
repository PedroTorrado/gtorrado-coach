/** Runs before `next build` on Vercel: apply DB migrations, then load any knowledge docs that changed on disk. */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function main() {
  const url = process.env.DATABASE_URL;
  // Preview builds show demo data and must never change the live database.
  if (process.env.VERCEL_ENV === "preview") { console.log("Preview build: skipping migrations."); return; }
  if (!url) { console.log("DATABASE_URL not set: skipping migrations."); return; }
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  await migrate(drizzle(client), { migrationsFolder: "db/migrations" });
  await client.end();
  console.log("Migrations applied.");
  // The files in /knowledge are GT's docs and win: any that changed replace the DB copy (the old one is kept in knowledge_versions).
  const { seedFromDisk } = await import("../lib/knowledge");
  console.log("Knowledge docs loaded:", (await seedFromDisk()).join(", ") || "none changed");
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
