import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** Shows how a deployment is configured, without revealing any secret. */
export async function GET() {
  let database: "up" | "down" | "missing" = "missing";
  if (process.env.DATABASE_URL) {
    try {
      // Loaded on demand, so a build without DATABASE_URL still succeeds.
      const { db } = await import("@/db");
      await db.execute(sql`select 1`);
      database = "up";
    } catch {
      database = "down";
    }
  }
  // The app runs without a database (see src/server/store.ts), so it is reported, not fatal.
  return Response.json({ ok: true, database, serverKey: Boolean(process.env.SARVAM_API_KEY?.trim()) });
}
