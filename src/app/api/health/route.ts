import { sql } from "drizzle-orm";
import { paintingOn } from "@/server/story";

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
  const serverKey = Boolean(process.env.SARVAM_API_KEY?.trim());
  const backdrops = paintingOn() ? "painted" : "preset";
  // What a live host still needs before real visitors rely on it.
  const notes = [
    ...(serverKey ? [] : ["SARVAM_API_KEY is not set: only showcases and visitors' own keys work."]),
    ...(database === "up" ? [] : ["No working DATABASE_URL: quotas, caches and the backdrop cap are per server instance."]),
    ...(backdrops === "painted" ? ["Set BACKDROP_MODE=preset to switch painted backdrops off."] : []),
  ];
  return Response.json({ ok: true, database, serverKey, backdrops, notes });
}
