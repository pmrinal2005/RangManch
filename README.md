# Rangmanch

Speak any story, watch it get drawn, voiced and animated. A character asks a
question, and your spoken answer changes the ending.

This repository is the **frontend** (spec v2, "Night Stage"). The routes in
`src/app/api` are stand-ins that answer with four prepared stories. They do not
understand speech, ideas or uploaded pages, and the interface says so wherever
it matters.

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
npm run dev
```

No environment variables are needed for the interface. Optional ones:

| Variable | Use |
|---|---|
| `NEXT_PUBLIC_FEEDBACK_URL` | Feedback form. Defaults to the issues page of the repository |
| `NEXT_PUBLIC_SITE_URL` | Address used in link previews. On Vercel the production address is used |
| `DATABASE_URL` | Only for `/api/health`, which nothing in the interface calls |

## Connecting the real server

Replace the route files in `src/app/api/*`. Request and response shapes are in
`src/lib/contracts.ts`; the client checks every response against them, and then
checks that every id points at something real.

| Route | Sends | Expects |
|---|---|---|
| `status` | nothing | `remainingStories`, `storiesPerDay`, `products`, `sample` |
| `brief` | form: `audio` or `text`, optional `hint` | `storyId`, `language`, `title`, `brief`, `remainingStories` |
| `spine` | `storyId`, `language`, `ruleIds` for drills | `story` with `entities[].nameLocal`, `question.safeLabel`, `question.unsafeLabel` |
| `scenes` | `storyId`, `language`, `part`, and `verdict` for endings | `scenes` |
| `asset` | `storyId`, `assetId`, `repair` | `asset`: shapes as data, never markup |
| `clef-check` | form: 256px PNG on white | `ok` |
| `tts` | `lineId`, `text`, `speaker`, `language` | `audioBase64`, or a `url` under `/audio` |
| `answer` | form: `audio`, or `choice` for a tapped button | `verdict`: safe, unsafe or unclear, and `heardEnglish` |
| `translate` | `storyId`, `language`, `sceneIds` | `story`, `scenes` |
| `extract` | form: `file` | `extraction`: page, blocks and rules. An empty `rules` list is fine |

- List a product in `status.products` only when it is really wired in, for
  example `{ "voice": "Product name" }`. "How it works" shows only that. Keys:
  `speak story draw voice answer ending`.
- Return `sample: false` from `status`, `brief` and `extract` to remove the
  sample notices.
- `answer` alone decides the verdict. Endings are requested only after it.
- When an open story ends, the client quietly asks for the other ending too, so
  a replay can go either way offline. That is two more scenes and their voices.
- The daily limit is a plain cookie in `src/server/mock.ts`. Enforce the real
  one on the server.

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

`public/audio` holds the four stories in nine languages. Punjabi and Odia have
no offline voice, so they play with captions. To record the voices again, see
the top of `scripts/voice-fixtures.py`. Check the licence of each Piper voice
before using the recordings commercially.

Fonts (Urbanist, Noto Sans) come from the `@fontsource-variable` npm packages
and are under the SIL Open Font License.

## Deploying to Vercel

Import the repository; `vercel.json` sets the rest.
