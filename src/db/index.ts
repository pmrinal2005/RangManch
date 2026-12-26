import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

// Supabase pooler certificates are not in Node's trust store, and pg would
// treat ?sslmode=require as full verification. Encrypt without verifying there.
const hosted = /supabase\.(co|com)/.test(databaseUrl);

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: hosted ? databaseUrl.replace(/[?&]sslmode=[^&]*/, "") : databaseUrl,
    ssl: hosted ? { rejectUnauthorized: false } : undefined,
    max: 4,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
