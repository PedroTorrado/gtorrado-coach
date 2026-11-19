/** Runs before `next build` on Vercel: apply DB migrations, then load knowledge docs that aren't in the DB yet. */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.log("DATABASE_URL not set: skipping migrations."); return; }
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  await migrate(drizzle(client), { migrationsFolder: "db/migrations" });
  const [{ n }] = await client`SELECT count(*)::int AS n FROM app.knowledge_docs`;
  await client.end();
  console.log("Migrations applied.");
  if (n === 0) {
    const { seedFromDisk } = await import("../lib/knowledge");
    console.log("Knowledge docs loaded:", (await seedFromDisk()).join(", "));
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
