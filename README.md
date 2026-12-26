# Rangmanch

Speak any story, watch it get drawn, voiced and animated. A character asks a
question, and your spoken answer changes the ending.

The routes in `src/app/api` are live Sarvam pipelines. A typed or spoken idea always
becomes a new story: with no key anywhere the app asks for one and keeps your
text. Prepared sample stories are only used by showcases and `?fixture=`/`?sim=`
rehearsals.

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
| `DATABASE_URL` | Recommended. Postgres for sessions, cache and quota (Supabase **transaction pooler** string; tables are created on first use). Without it, or while it is unreachable, the story session travels encrypted with the browser and stories still work, but the daily caps are only per server instance |
| `SESSION_SECRET` | Optional. Encrypts that browser-held session; defaults to a value derived from the Sarvam key |
| `DRAW_MODEL` | Default `deepseekv4.1-flash-1214`, the bake-off pick (reported 8 of 10, AI-scored; raw results are not in the repo, so re-run and score it blind before relying on it) |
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
- `scripts/record-showcases.mjs`: records the showcase voices with Bulbul.

## What stays on the device

The newest ten finished stories are kept in IndexedDB: story, scenes, drawings
and generated voices. Mic recordings, answer transcripts, uploaded pages and
drills are never saved.

## Sample voices and fonts

The showcase voice files are in `public/audio` (260 lines: hi en ta bn mr).
Commit that folder so deployed showcases have sound. To check or re-record:

```
node scripts/record-showcases.mjs --check   # lists missing files (free)
node scripts/record-showcases.mjs --yes     # hi en ta bn mr, 260 lines, about 20 credits
git add public/audio src/fixtures/voiced.json
```

Add `--all` to record all eleven languages (about 45 credits).

Fonts (Urbanist, Noto Sans) come from the `@fontsource-variable` npm packages
and are under the SIL Open Font License.

## Deploying to Vercel

1. Import the repository; `vercel.json` sets the framework, headers and region.
2. Add `SARVAM_API_KEY` (server-only) and, strongly recommended, `DATABASE_URL`
   (Supabase **transaction pooler** string), then redeploy with `public/audio`.
   Without a database stories still work, but the 60-credit daily cap is not
   shared between instances, so anyone can spend more of your credits.
3. Check `/api/health` shows `"serverKey":true` and `"database":"up"`, and
   `POST /api/status` with `{}` returns `"sample":false`.

There is no service worker: showcases keep playing offline in a tab that is
already open, but a reload without a network does not work.

## Browser test

`node scripts/e2e-ui.mjs <url> [spoken.wav ...]` plays 10 stories through the UI
on a phone-sized screen (needs Playwright; see the top of the file).

## Verification

| Command | Needs a key | What it proves |
|---|---|---|
| `npm run build && node scripts/verify-pipeline.mjs` | no | Request shapes, branching, trust boundaries, drill grounding, language cache, quota. Sarvam is a local stand-in, Postgres is real |
| `node scripts/verify-ui.mjs <url>` | no | Showcases offline: both endings, eleven languages, no API calls |
| `npm run build && node scripts/verify-stateless.mjs` | no | Typed stories are new and complete across two instances with no database |
| `npm run build && node scripts/verify-late-repair.mjs` | no | A late drawing repair waits for the next scene (needs Playwright) |
| `node scripts/render-audit-sheets.mjs` | no | Contact sheets for human review in `docs/live` (needs Playwright) |
| `node scripts/check-wrapping.mjs` | no | Canvas captions in eleven scripts |
| `node scripts/test-answers.mjs --yes` | about 0.5 cr | Phase 2 gate: 34 of 40, no unsafe scored safe |
| `node scripts/calibrate-clef.mjs draw\|label\|score` | about 10 cr | Clef threshold on 30 hand labels |
| `node scripts/smoke-languages.mjs --yes` | about 2 cr | Story, voice and translation per language |
| `IDEAS=scripts/gate30.json node scripts/e2e-ui.mjs <url> --yes` | about 150 cr | Phase 3 gate: 30 unseen prompts (start the server with `DAILY_CREDIT_CAP=200`) |

Results against the real API: `docs/LIVE_VERIFICATION.md`.
Earlier stand-in status per checklist item: `docs/PHASE_2_3_REPORT.md`.
