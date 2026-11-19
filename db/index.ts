import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { env } from "@/lib/env";

type DB = ReturnType<typeof drizzle<typeof schema>>;

const g = globalThis as unknown as { __sql?: postgres.Sql; __db?: DB };

/** One small pool per server instance. `prepare: false` keeps it compatible with Neon's pooled URL. */
export function sql(): postgres.Sql {
  g.__sql ??= postgres(env("DATABASE_URL"), { max: 3, prepare: false, idle_timeout: 20 });
  return g.__sql;
}

export function db(): DB {
  g.__db ??= drizzle(sql(), { schema });
  return g.__db;
}

export { schema };
