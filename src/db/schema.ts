// The same tables are also created on first use by src/server/store.ts.
import { boolean, doublePrecision, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const sessions = pgTable("rm_sessions", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const cache = pgTable("rm_cache", {
  hash: text("hash").primaryKey(),
  kind: text("kind").notNull(),
  value: jsonb("value").notNull(),
  approved: boolean("approved").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const usage = pgTable(
  "rm_usage",
  {
    day: text("day").notNull(),
    scope: text("scope").notNull(),
    stories: integer("stories").notNull().default(0),
    credits: doublePrecision("credits").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.scope] })],
).enableRLS();

/* Private rooms. Also created on first use by src/server/rooms.ts. */
export const rooms = pgTable("rm_rooms", {
  code: text("code").primaryKey(),
  data: jsonb("data").notNull(),
  version: integer("version").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}).enableRLS();

export const roomClips = pgTable("rm_room_clips", {
  id: text("id").primaryKey(),
  roomCode: text("room_code")
    .notNull()
    .references(() => rooms.code, { onDelete: "cascade" }),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();
