# Supabase setup (Free Tier)

Private "Pass-the-Mic" rooms need a Postgres database. Solo story, drill and
showcases work without it.

1. Create a free project at supabase.com (pick a region near Mumbai, `ap-south-1`).
2. SQL Editor: run `migrations/20261201000000_rangmanch.sql`
   (optional: then `20261201000001_room_cleanup.sql` after enabling `pg_cron`).
3. Add these environment variables in Vercel (Project > Settings > Environment Variables):

| Variable | Required | Where to find it |
|---|---|---|
| `DATABASE_URL` | yes, for rooms | Connect > **Transaction pooler** string (port 6543), with your DB password |
| `NEXT_PUBLIC_SUPABASE_URL` | optional | Project Settings > API > Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | optional | Project Settings > API > anon / publishable key |
| `SARVAM_API_KEY` | optional | Lets the site generate without a visitor key |

4. Redeploy (the `NEXT_PUBLIC_` values are baked in at build time).

With the two optional Supabase values, devices are told about changes instantly
through Realtime **Broadcast** (the message carries no data). Without them the
room still works by checking about once a second.

## What is stored

- `rm_rooms`: room state, display names, hashed seat tokens, hashed passcode.
- `rm_room_clips`: a turn's voice clip until the beat is made, and the latest scene.
- Never the Sarvam key. It stays in the host's browser and is only sent to this
  app's generation routes, which do not store or log it.
- Rooms expire after 24 hours. "End & delete room" removes the room and its clips at once.
