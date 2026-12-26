# Rangmanch

Speak any story, watch it get drawn, voiced and animated. A character asks a
question, and your answer changes the ending.

This repository is the **frontend**. The routes in `src/app/api` are stand-ins
that answer with four prepared stories. They do not understand speech, ideas or
uploaded pages, and the interface says so wherever it matters.

## Connecting the real server

1. Replace the route files in `src/app/api/*`. Request and response shapes are
   in `src/lib/contracts.ts`, and the client validates every response with them.
2. In `/api/status`, list the products that are really wired in, for example
   `{ products: { voice: "Product name" }, sample: false }`. "How it works"
   shows only what is listed. Keys: `speak story draw voice answer ending`.
3. Return `sample: false` from `/api/brief` and `/api/extract` to remove the
   "sample" notices.
4. The daily limit is a plain cookie in `src/server/mock.ts`. Enforce the real
   one on the server.

`/api/answer` alone decides whether an answer is safe. Options are sent to the
client as neutral `a` and `b`.

## Rehearsing states

`?fixture=peacock|elephant|kite|spill` forces one story, skips the daily limit
and plays a scripted reply to a spoken answer. Add `&sim=` with one or more of:

| sim | What it rehearses |
|---|---|
| `429` `402` `422` `503` `503-hard` | server errors |
| `unsuitable` | idea turned down |
| `slow-hero` `slow-scene` | late drawing, late scene |
| `asset` `asset-once` `clef` | broken drawing, repaired drawing, failed hero check |
| `voice` `translate` `extract` | service failures |
| `unclear` `say-unsafe` | spoken answers |

Timings are logged to the console with the prefix `[rangmanch]`.

## Structure

- `src/lib/render/draw.ts`: the only renderer. Pure function of story, assets,
  timeline and time.
- `src/lib/state/machine.ts`: the reducer that owns the phase.
- `src/lib/state/engine.ts`: requests, audio, loading order and controls.
- `src/fixtures`: sample stories, drawings and the sample page.
- `scripts/voice-fixtures.py`: records the sample voices offline with Piper.

Fonts (Urbanist, Noto Sans) come from the `@fontsource-variable` npm packages
and are under the SIL Open Font License. Check the
licence of each Piper voice before using the sample recordings commercially.

## Deploying to Vercel

Import the repository; `vercel.json` sets the rest. No environment variables are
needed for the interface. `/api/health` needs `DATABASE_URL` and answers 500
without it, but nothing in the interface calls it.
