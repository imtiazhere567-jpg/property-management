import "server-only";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { migrations } from "./migrations.generated";

/**
 * One database API, two engines:
 *  - DATABASE_URL set  -> Neon serverless Postgres (production on Vercel)
 *  - no DATABASE_URL   -> PGlite, a real Postgres running inside the app, stored in ./.data
 * Migrations are applied and demo data is seeded automatically on first use.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

type GlobalDb = { promise?: Promise<DB> };
const g = globalThis as unknown as { __rentflowDb?: GlobalDb };
g.__rentflowDb ??= {};

async function createDb(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    return drizzle(neon(url), { schema }) as unknown as DB;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  // On Vercel only /tmp is writable; without Neon the demo still runs there (data resets per instance).
  const dir = process.env.PGLITE_DIR ?? (process.env.VERCEL ? "/tmp/pglite" : "./.data/pglite");
  const { mkdirSync, renameSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  let client: InstanceType<typeof PGlite>;
  try {
    client = new PGlite(dir);
    await client.waitReady;
  } catch (err) {
    // A dev server killed mid-write can leave the local folder unreadable. It only holds
    // demo data, so set it aside and start fresh (it is reseeded automatically).
    console.warn("[rentflow] Local database could not be opened; starting a fresh one.", err);
    renameSync(dir, `${dir}-unreadable-${Date.now()}`);
    mkdirSync(dir, { recursive: true });
    client = new PGlite(dir);
    await client.waitReady;
  }
  return drizzle(client, { schema }) as unknown as DB;
}

async function migrate(db: DB) {
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS "_rf_migrations" ("name" text PRIMARY KEY, "applied_at" timestamptz NOT NULL DEFAULT now())`));
  const done = await db.execute(sql.raw(`SELECT name FROM "_rf_migrations"`));
  const applied = new Set(rowsOf<{ name: string }>(done).map((r) => r.name));
  for (const m of migrations) {
    if (applied.has(m.name)) continue;
    for (const statement of m.statements) await db.execute(sql.raw(statement));
    await db.execute(sql`INSERT INTO "_rf_migrations" ("name") VALUES (${m.name})`);
  }
}

/** Drivers return rows in slightly different shapes; normalise them. */
export function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return ((result as { rows?: T[] })?.rows ?? []) as T[];
}

export function getDb(): Promise<DB> {
  g.__rentflowDb!.promise ??= (async () => {
    const db = await createDb();
    await migrate(db);
    const { ensureSeeded } = await import("@/lib/seed");
    await ensureSeeded(db);
    return db;
  })().catch((err) => {
    g.__rentflowDb!.promise = undefined;
    throw err;
  });
  return g.__rentflowDb!.promise;
}

export { schema };
