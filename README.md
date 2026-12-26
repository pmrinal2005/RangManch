# Rangmanch

Speak any story, watch it get drawn, voiced and animated. A character asks a
question, and your spoken answer changes the ending.

The routes in `src/app/api` are live Sarvam pipelines. With no key at all they
fall back to four prepared sample stories, and the interface says so.

**Keys:** set `SARVAM_API_KEY` on the server, or press the **Add Sarvam key**
pill at the top of the home page. A visitor's key stays in their browser, is
forwarded per request, is never stored, and skips the site's daily limits.

## Screens

| Route | Screen |
|---|---|
| `/` | Home: hero, composer, how to play, gallery, drill |
| `/story/new` | Stage, live generation |
| `/story/[id]` | Replay of a story saved on this device |
| `/showcase/[slug]` | Stage, finished showcase. No API calls |
| `/drill` | Safety drill workspace, paper theme |

How it works, Help, Limitations, Privacy, Settings and Recent stories are dialogs.

## Run it

```
npm install
cp .env.example .env.local
npm run dev
```

| Variable | Use |
|---|---|
| `SARVAM_API_KEY` | Live stories for everyone (3 per IP per day, 60 credits per day) |
| `DATABASE_URL` | Postgres for sessions, cache and quota. For Supabase use the **transaction pooler** string. Tables are created on first use. Without it, memory is used, which does not work on Vercel |
| `DRAW_MODEL` | Bake-off winner. Default `sarvam-105b` (**not yet bake-off tested**) |
| `DRAW_MODE` | `library` if the bake-off gate fails |
| `STORY_MODEL` | Default `sarvam-105b-conversations` |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_FEEDBACK_URL` | Optional |

## Phase 0: smoke test and bake-off

These need a real key and spend credits.

```
node scripts/smoke.mjs                               # under 2 credits
node scripts/bakeoff/run.mjs --round 1               # prints the estimate only
node scripts/bakeoff/run.mjs --round 1 --yes         # about 12 credits, worst 22
node scripts/bakeoff/sheet.mjs                       # blind scoring at localhost:4477
node scripts/bakeoff/run.mjs --round 2 --finalists <printed by the sheet> --yes
```

Drawings are cached with `approved = false` in `rm_cache`. After reviewing one,
set `approved = true` so it is never overwritten.

## Rehearsing states

`?fixture=peacock|elephant|kite|spill` forces one story, skips the daily limit
and plays a scripted reply to a spoken answer. Add `&sim=` with one or more of
these, separated by commas. Both last until the page is reloaded without them.

| sim | What it rehearses |
|---|---|
| `429` `402` `422` `503` `503-hard` `spine` | server errors |
| `unsuitable` | idea turned down |
| `slow-hero` `slow-scene` | late drawing, late scene |
| `asset` `asset-once` `clef` | broken drawing, repaired drawing, failed blind test |
| `voice` `translate` `extract` `no-rules` | service failures, a page without rules |
| `unclear` `say-unsafe` | spoken answers |

Timings are logged to the console with the prefix `[rangmanch]`.

## Structure

- `src/lib/render/draw.ts`: the stage renderer. A pure function of story,
  assets, timeline and time. `poster.ts` shows the same scenes in landscape.
- `src/lib/state/machine.ts`: the one reducer that owns the phase.
- `src/lib/state/engine.ts`: requests, audio, loading order and controls.
- `src/lib/storage`: settings (localStorage) and recent stories (IndexedDB).
- `src/fixtures/showcases.ts`: the showcase manifest.
- `scripts/voice-fixtures.py`: records the sample voices offline with Piper.

## What stays on the device

The newest ten finished stories are kept in IndexedDB: story, scenes, drawings
and generated voices. Mic recordings, answer transcripts, uploaded pages and
drills are never saved.

## Sample voices and fonts

`public/audio` is **not committed** to the repository, so showcases currently
play with captions only. To record the sample voices, see
the top of `scripts/voice-fixtures.py`. Check the licence of each Piper voice
before using the recordings commercially.

Fonts (Urbanist, Noto Sans) come from the `@fontsource-variable` npm packages
and are under the SIL Open Font License.

## Deploying to Vercel

1. Import the repository; `vercel.json` sets the framework, headers and region.
2. Add `DATABASE_URL` (Supabase pooler) and, optionally, `SARVAM_API_KEY`.
3. Deploy. Routes that call Sarvam allow up to 60 seconds.
