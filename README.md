<div align="center">

# ✦ RANGMANCH ✦

### *Speak any story. Watch it get drawn, voiced and animated.*

**Sarvam Year-End Hackathon · Open Initiative Track**

<br/>

[![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Canvas 2D](https://img.shields.io/badge/Canvas_2D-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)
[![Web Audio](https://img.shields.io/badge/Web_Audio-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![Drizzle](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Sarvam AI](https://img.shields.io/badge/Sarvam_AI-only-FF8A3D?style=for-the-badge)](https://docs.sarvam.ai)
[![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com/)

<br/>

**🌐 Live Deployment** · [`rangmanchbymrinal.vercel.app`](https://rangmanchbymrinal.vercel.app/)
**📦 Repository** · [`github.com/pmrinal2005/RangManch`](https://github.com/pmrinal2005/RangManch)

---

*Say an idea in your language. A title card sketches in, characters draw themselves stroke by stroke, three scenes play with voices, a character asks you what to do, and your spoken (or tapped) answer picks the ending. Or upload one page of safety rules and practise it as a short drill.*

</div>

---

## 📖 Table of Contents

1. [The Name — Rangmanch](#-1-the-name--rangmanch)
2. [Project Overview](#-2-project-overview)
3. [Why This Submission Stands Apart](#-3-why-this-submission-stands-apart)
4. [Architecture — Small Calls, One Pure Renderer](#-4-architecture--small-calls-one-pure-renderer)
5. [The Critical Insight — The Model Describes, Code Composes](#-5-the-critical-insight--the-model-describes-code-composes)
6. [Tech Stack](#-6-tech-stack)
7. [Feature Catalogue (Must · Should · Extras)](#-7-feature-catalogue-must--should--extras)
8. [Project Structure](#-8-project-structure)
9. [Core Engine — Module Walkthrough](#-9-core-engine--module-walkthrough)
10. [Performance, Reliability & Safety Hygiene](#-10-performance-reliability--safety-hygiene)
11. [Data Model](#-11-data-model)
12. [User Guide](#-12-user-guide)
13. [Local Development](#-13-local-development)
14. [Deployment](#-14-deployment)
15. [Constraints Compliance Matrix](#-15-constraints-compliance-matrix)
16. [Roadmap & Future Work](#-16-roadmap--future-work)
17. [License](#-17-license)

---

## ✦ 1. The Name — Rangmanch

> **रंगमंच** · *Raṅgmañc* — "the stage", "the theatre"

| Root | Meaning | Why it matters here |
|---|---|---|
| **रंग** *(Rang)* | Colour; also the mood and play of a performance. | Every story is painted live on a canvas from plain shapes and a small colour palette. |
| **मंच** *(Mañc)* | A raised platform, the stage. | One 9:16 stage with curtains, backdrops, a cast, captions and two possible endings. |

**Rangmanch** is named after what it *does*. It is not a chatbot and not a video generator. It is a small theatre that stages whatever you say, then asks the audience to decide what happens next.

---

## ✦ 2. Project Overview

### The problem

Instructions and lessons often arrive as dense text, sometimes in the wrong language, and nobody checks whether they were understood.

### Who it is for

Parents, teachers, children, frontline and health workers, and trainers.

### Two modes

| Mode | Input | Output |
|---|---|---|
| **Open story** | Any spoken or typed idea | Three scenes, a question, and a safe or unsafe ending |
| **Safety drill** | One page of rules (PDF, PNG or JPEG, up to 4 MB) | A short scene built only from the rules on that page, with each scene linked to its source |

### The honest promise

> *"Say any scene and get a drawn version."*

Likenesses of real people, complex interactions and abstract ideas will look rough. The app says so on its home screen and in its Limitations dialog. Safety drills carry the label **"Comprehension aid, not certification."**

### Current state at a glance

| Item | State |
|---|---|
| Both modes, voice answer, tap answer, language switch | Implemented |
| Four showcase stories with no API calls | Implemented, 260 recorded voice lines committed (hi, en, ta, bn, mr) |
| Live deployment | Online. It currently has **no server Sarvam key and no database** (see [§14](#-14-deployment)), so new live stories need the visitor's own key |
| Human sign-off (real phones, users, native speakers, blind drawing scores) | **Not done yet** (see [§16](#-16-roadmap--future-work)) |

---

## ✦ 3. Why This Submission Stands Apart

Animated explainers already exist. Rangmanch leads with **the interaction**: the story stops, a character asks *you*, and your answer changes what happens.

1. **Open-vocabulary drawing** — characters and objects are drawn from model-generated shape data, not picked from a fixed sprite set (people use a hand-built rig; see [§5](#-5-the-critical-insight--the-model-describes-code-composes)).
2. **A spoken choice that branches the story** — Saaras v4 translates the answer to English and Sarvam Prism judges it, with negation handling and a second "does this break the rule?" veto.
3. **Never a blank stage** — title card, held last frame, labelled stand-in shapes, captions when a voice is missing, and buttons when speech is unavailable.
4. **Grounded drills** — drill lines are checked against the text extracted from the page. An unsupported line is replaced by the rule itself, and no consequence is invented.
5. **Sarvam only** — every AI call goes to `api.sarvam.ai` through one server file.
6. **Works on a free tier** — keys stay server-side or in the visitor's browser, a daily quota protects credits, and stories still work if the database is missing.

---

## ✦ 4. Architecture — Small Calls, One Pure Renderer

```
┌──────────────────────────── BROWSER (Next.js / React) ─────────────────────────────┐
│                                                                                    │
│   Recorder ──►  StoryEngine  ──►  draw()  ──►  <canvas> stage (360 × 640 units)    │
│   (mic, 25 s)   (requests,        (pure)                                           │
│                  loading order,       ▲                                            │
│                  state machine)       └── StagePlayer (audio clock + envelopes)    │
│        │              │                                                            │
│        │              └── offscreen canvas ──► 256 px PNG (hero blind test)        │
│        │              └── IndexedDB (10 recent stories) · localStorage (settings)  │
└────────┼───────────────────────────────────────────────────────────────────────────┘
         │  one small POST per job
         ▼
┌──────────────────── SERVER ROUTES (src/app/api) ────────────────────┐
│  key handling · zod validation · quota · cache · sealed sessions    │
│                                                                     │
│  /brief  /spine  /scenes  /asset  /clef-check  /tts  /answer        │
│  /translate  /extract  /status  /key-check  /health                 │
└───────────────┬───────────────────────────────────┬─────────────────┘
                ▼                                   ▼
        SARVAM APIs                        PostgreSQL (optional)
        Dictate · 105B Conversations       rm_sessions · rm_cache · rm_usage
        drawing model · Clef · Prism       (absent: memory cache, per-instance
        Bulbul · Saaras · Translate         caps, session sealed in browser)
        Document AI Extract

STATIC: 4 showcase stories + public/audio play with no API calls
```

### Pipeline

```
idea ──► /brief      Dictate (voice only) → Prism: suitable? which language? → title + one-line brief
     ──► /spine      Call A: frozen plan (entities, 3 beats, question, endings) + scene 1
                       ├─► /asset        heroes in parallel, other props two at a time
                       │     └─► /clef-check  blind test for heroes → at most one repair
                       ├─► /scenes s1 → /tts → curtain up (heroes get up to 10 s)
                       │     └─ server starts in the background, in parallel:
                       │          Call B1: scenes 2–3
                       │          Call B2: safe + unsafe endings
                       └─► /scenes s2, s3, question → /tts
     ──► question ──► /answer   tap → verdict directly
                                voice → Saaras v4 (translate) → Prism → safe | unsafe | unclear
     ──► /scenes ending-1, ending-2 ──► confetti on a safe ending
     ──► the other ending is fetched afterwards so a saved replay can go either way
```

**Crucial invariants**

- `draw(ctx, story, assets, timeline, tMs)` is **pure**. The same inputs give the same picture, and loading happens outside it.
- **Audio duration sets scene duration.** Without audio, text length does.
- Later model calls follow the **frozen spine** and may not add characters.
- Each drawing is made once and reused; identical requests hit the cache.
- The verdict is decided on the server in `/api/answer`, and `/api/scenes` refuses endings until a verdict exists.
- A generation route never runs longer than its `maxDuration` (60 s or less).

---

## ✦ 5. The Critical Insight — The Model Describes, Code Composes

A language model is unreliable at pixel positions and strict formats. Rangmanch therefore asks it only for **meaning**, and lets code do the rest.

| The model returns | Code decides |
|---|---|
| Who is on stage, an action, a mood | Position, scale, depth, entry and drift (`src/lib/story/compile.ts`) |
| Relations such as `on`, `holding`, `riding` | Who rests on whom, with loops and double bases rejected |
| Drawing JSON in a 100 × 100 box | Validation of every coordinate and path command (`src/lib/story/drawing.ts`) — data only, never markup |
| "This is a person" | A reviewed hand-built rig is used instead of a generated drawing (`src/server/people.ts`) |

### What the real API taught us

These findings are recorded in [`docs/PHASE_REPORT.md`](docs/PHASE_REPORT.md) and [`docs/LIVE_VERIFICATION.md`](docs/LIVE_VERIFICATION.md):

- **Strict `json_schema` broke story generation.** `sarvam-105b-conversations` looped on whitespace and only 1 of 12 plans finished. The fix is `json_object` mode, the schema written into the prompt, zod validation and up to three attempts.
- **The story model is not the drawing model.** `sarvam-105b` was recognised 0 of 5 times in bake-off round 1 (both prompt styles). The shipped drawing model is `deepseekv4.1-flash-1214` with a two-example prompt (8 of 10, **AI-scored**, raw results not in git).
- **Small model slips are repaired in code, not re-bought.** Ids like `bus_driver`, extra heroes, a stray asker or an extra scene are fixed by `tidy()` and the scene checks.
- **The language can drift.** A Tamil story once returned English buttons, so every visible string is now checked for the right script.

---

## ✦ 6. Tech Stack

<div align="center">

| Layer | Technology | Why |
|---|---|---|
| **Framework** | Next.js 16 (App Router) + React 19 | Static showcase pages and server routes in one project |
| **Language** | TypeScript 5.9 (strict) + zod 4 | Every network shape is validated on both sides |
| **Styling** | Tailwind CSS 4 | Dark "stage" theme and light "paper" drill theme |
| **UI primitives** | Radix UI (dialog, popover, switch, tabs, tooltip), lucide-react | Accessible controls |
| **Motion** | `motion` + CSS; Canvas 2D for the stage | UI transitions separate from story rendering |
| **Audio** | Web Audio API, MediaRecorder | AudioContext clock keeps mouths and captions in step |
| **State** | `StoryEngine` class + reducer + `useSyncExternalStore` | One owner of the phase, outside React |
| **PDF preview** | `pdfjs-dist` | Shows page 1 of an uploaded PDF in the browser |
| **Database** | PostgreSQL + Drizzle ORM (`pg`) | Sessions, cache and quota; works with Supabase |
| **Device storage** | IndexedDB, `localStorage` | Recent stories and settings; no accounts |
| **Fonts** | Urbanist + Noto Sans (`@fontsource-variable`) | All Indic scripts used by the app (SIL OFL) |
| **Hosting** | Vercel, region `bom1` | Close to Indian users |

</div>

### Sarvam stack

| Job | Model / product | Priority | Where |
|---|---|:-:|---|
| Story spine, scenes, endings, title | `sarvam-105b-conversations` | Must | `server/story.ts`, `api/brief` |
| Drawing | `deepseekv4.1-flash-1214` (bake-off pick) | Must | `server/draw.ts` |
| Voices | Bulbul v4 Flash (`bulbul:v4-flash`), MP3 24 kHz | Must | `server/sarvam.ts`, `server/voices.ts` |
| Answer transcription | Saaras v4 (`saaras:v4`, translate mode) | Must | `server/sarvam.ts` |
| Checks and branch | Sarvam Prism (`sarvam-prism`) | Must | `server/branch.ts`, `server/story.ts` |
| Drawing check | Clef | Should | `server/clef.ts` |
| Idea cleanup | Dictate (`/v2/dictate`) | Should | `api/brief` |
| Language switch | `sarvam-translate:v1`, `mayura:v1` as second opinion | Should | `server/story.ts` |
| Page to rules | Document AI Extract (basic mode) | Should | `server/extract.ts` |

---

## ✦ 7. Feature Catalogue (Must · Should · Extras)

### Must

<div align="center">

| # | Feature | Where | How |
|:-:|---|---|---|
| 1 | **Speak or type an idea** | `Composer.tsx`, `recorder.ts`, `api/brief` | Mic opens only on tap; 25 s limit; typed text up to 500 characters; no language dropdown for ideas |
| 2 | **Story plan and scenes** | `server/story.ts` | Frozen spine, scene 1 first, scenes 2–3 and endings in parallel |
| 3 | **Self-drawing characters** | `server/draw.ts`, `sketch.ts`, `DrawingQueue.tsx` | Strokes sketch in over 1.5 s; live drawing status per asset |
| 4 | **Voiced, animated playback** | `draw.ts`, `player.ts`, `envelope.ts` | Mouth follows loudness; blinking; camera; captions |
| 5 | **Question and spoken answer** | `AnswerDock.tsx`, `api/answer` | Voice or tap; unclear is re-asked once, then buttons only |
| 6 | **Branching ending** | `server/branch.ts`, `EndingCard.tsx` | Safe or unsafe, decided on the server |

</div>

### Should

<div align="center">

| # | Feature | Where | How |
|:-:|---|---|---|
| 7 | **Blind drawing check** | `api/clef-check`, `server/clef.ts` | Clef picks among the target, four look-alikes and "unrecognisable"; one repair |
| 8 | **Spoken idea cleanup** | `dictate()` | Falls back to the raw transcript if the finishing step did not run |
| 9 | **Language switch** | `api/translate`, `LanguagePicker.tsx` | 11 languages; translations checked by Prism, a doubtful one retried with a second model |
| 10 | **Safety drill** | `DrillScreen.tsx`, `server/extract.ts` | Extract rules with their boxes, check them, play a scene, open the source drawer |

</div>

### 🎁 Extras

<div align="center">

| Extra | Where | Behaviour |
|---|---|---|
| **Showcases** | `src/fixtures/`, `/showcase/[slug]` | Four finished stories (peacock mechanic, umbrella elephant, kite and crow, spill in bay four), both endings, 11 caption languages |
| **Bring your own key** | `KeyPill.tsx`, `api/key-check` | Kept in the browser, tested at no credit cost, skips the site's daily limits |
| **Recent stories** | `storage/recents.ts`, `/story/[id]` | Newest 10 finished open stories replay from the device |
| **No-database mode** | `server/store.ts` | Story session travels with the browser, encrypted with AES-256-GCM |
| **Accessibility and comfort** | Settings dialog | Captions in three sizes, reduce motion, mute, keyboard shortcuts, screen-reader live line |
| **Rehearsal switches** | `?fixture=` / `?sim=` | Reproduce errors and late assets without a key |

</div>

**Languages:** Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia and English.

---

## ✦ 8. Project Structure

```
RangManch/
├── public/audio/{elephant,kite,peacock,spill}/{hi,en,ta,bn,mr}/*.mp3   ← 260 showcase lines
├── src/
│   ├── app/
│   │   ├── page.tsx                  ← Home
│   │   ├── story/new/ · story/[id]/  ← live stage · saved replay
│   │   ├── showcase/[slug]/          ← prerendered showcases
│   │   ├── drill/                    ← safety drill workspace
│   │   ├── layout.tsx · globals.css · error / not-found pages · icon.svg
│   │   └── api/
│   │       ├── brief · spine · scenes · asset · clef-check
│   │       ├── tts · answer · translate · extract
│   │       └── status · key-check · health
│   │
│   ├── server/                       ← 🔑 SERVER-ONLY PIPELINE
│   │   ├── sarvam.ts                 ← the only file that talks to Sarvam
│   │   ├── story.ts                  ← planning, scenes, grounding, translation
│   │   ├── draw.ts · drawing-prompt.json · people.ts
│   │   ├── clef.ts · branch.ts · extract.ts · voices.ts
│   │   ├── route.ts                  ← key / sample / error handling
│   │   ├── store.ts                  ← sessions, cache, quota
│   │   ├── mock.ts · sample/         ← stand-in responses
│   │
│   ├── lib/
│   │   ├── contracts.ts              ← zod schemas + reference checks
│   │   ├── api.ts                    ← client calls, retries, sealed sessions
│   │   ├── state/                    ← engine · machine · timeline · ui · boot
│   │   ├── render/                   ← draw · sketch · rig · backdrops · layout · poster
│   │   ├── story/                    ← compile · drawing
│   │   ├── audio/                    ← recorder · player · envelope
│   │   ├── storage/                  ← apiKey · session · settings · recents
│   │   ├── hooks/ · fonts.ts · strings.ts · upload.ts · pdfPage.ts
│   │
│   ├── components/
│   │   ├── home/ · stage/ · question/ · drill/ · shell/ · common/
│   │
│   ├── fixtures/                     ← showcase stories, art, text, audio manifest
│   └── db/                           ← Drizzle client + schema
│
├── scripts/                          ← smoke, bake-off, calibration, verification
├── docs/                             ← phase reports, live verification, sign-off checklist
├── .env.example
├── drizzle.config.json · next.config.ts · tsconfig.json
├── vercel.json
└── package.json
```

---

## ✦ 9. Core Engine — Module Walkthrough

### `lib/state/engine.ts` — *the conductor*
`StoryEngine` lives outside React. It orders requests (heroes first, scene 1 before the rest), decodes voices, holds the last frame when a scene is late, swaps late drawings in silent gaps, handles language switching and replays, and aborts everything when a story is left.

### `lib/state/machine.ts` — *one owner of the phase*
A reducer with an explicit transition table (`home → recording → briefing → spine → drawing → playing → question → answering → judging → ending → done`, plus `showcase`). Illegal moves return the same state.

### `lib/render/draw.ts` — *the pure renderer*
Paints backdrop, figures, faces, question spotlight, ending tint, captions and confetti from `(story, assets, timeline, tMs)`. No clocks, loading or randomness. The same `drawAssetSquare` draws cast chips and the Clef test image.

### `lib/audio/player.ts` — *the clock*
While voices play, scene time is AudioContext time, so lips and captions cannot drift. Silent scenes use the system clock. It also handles browsers that block sound until the first tap.

### `server/sarvam.ts` — *the only door to Sarvam*
At most 8 calls in flight per server instance. Retries 429 (honouring a short `Retry-After`), 503 and dropped connections; never blindly retries 400 or 422. Logs never include the key.

### `server/story.ts` — *story brain*
Call A, B1 and B2 with caching and in-flight de-duplication, `tidy()` repairs, script checks, drill grounding, translation with a faithfulness check, and conversion to the client contract.

### `server/draw.ts` + `server/clef.ts` — *drawing and judging*
People go to the rig; drill equipment uses reviewed art (gloves, goggles, spill kit) and other safety gear is never generated. Everything else is generated, validated and cached as unapproved. The Clef option list removes synonyms and look-alike "cousins" that would split the score.

### `server/branch.ts` — *the decision*

| Rule | Value |
|---|---|
| Minimum probability for `safe` or `unsafe` | 0.80 |
| Veto that downgrades `safe` to `unclear` | "breaks the rule" ≥ 0.50 |
| Direction of the veto | It can only make the result more cautious |

### `server/store.ts` — *state, cache, quota*
Creates its tables on first use. If the database is missing or unreachable, it retries after 30 s and meanwhile uses memory plus sealed browser sessions.

### API reference

All routes are `POST` except `/api/health`.

| Route | Input | Result |
|---|---|---|
| `/api/brief` | form: `text` or `audio` (≤ 4 MB) | `ok` + story id, language, title · `unsuitable` · `unheard` · `nokey` |
| `/api/spine` | `storyId`, `language`, `ruleIds?` | Story (cast, palette, question) |
| `/api/scenes` | `storyId`, `language`, `part`, `verdict?` | Placed scene with lines |
| `/api/asset` | `storyId`, `assetId`, `repair` | Drawing data |
| `/api/clef-check` | form: PNG (≤ 300 kB), ids | `{ ok }` |
| `/api/tts` | line, speaker (`?live=1` for showcase lines) | Base64 MP3 or a file URL |
| `/api/answer` | form: `choice` or `audio` | `safe` · `unsafe` · `unclear` + what was heard |
| `/api/translate` | `storyId`, `language`, `sceneIds` | Story and scenes in that language |
| `/api/extract` | form: page file or `sample=true` | Rules with page boxes |
| `/api/status` | `{}` | Stories left, products, `sample` flag |
| `/api/key-check` | header `x-sarvam-key` | `{ ok }` |
| `GET /api/health` | — | `{ ok, database, serverKey }` |

---

## ✦ 10. Performance, Reliability & Safety Hygiene

### Speed
- ✅ The curtain waits for scene 1 and the first drawing of each hero (10 s cap), not for Clef or repairs.
- ✅ Scenes 2–3 and both endings are generated in parallel in the background.
- ✅ Canvas resolution is capped at 2× device pixel ratio; backdrops are cached as layers.
- ✅ Showcase pages are prefetched, and their voices and fonts are preloaded (skipped when the browser asks to save data).

### Reliability
- ✅ Every response is validated with zod, then checked for broken ids, before it reaches `draw()`.
- ✅ A failed drawing becomes a labelled shape; a failed voice becomes captions; a failed Clef call is skipped.
- ✅ Quota exhaustion falls back to buttons or showcases instead of a stuck screen.
- ✅ A lost session is detected (`410`) and the story is restarted once.

### Keys, privacy and abuse limits
- ✅ The server key is never sent to the browser. A visitor key is forwarded per request and not stored on the server.
- ✅ 3 new stories per IP per day and 60 estimated credits per day in total (India time). IPs are hashed.
- ✅ Row level security is enabled on all three tables.
- ✅ Mic audio is not stored. An uploaded page file is not stored; its extracted rules are.
- ✅ A repair triggered by a browser-supplied PNG never overwrites the shared drawing cache.
- ✅ `?live=1` TTS takes its words from the bundled showcase, not from the request.
- ℹ️ With a database, the server keeps story sessions (including the idea text), plans, drawings, translations and generated voices. There is no automatic expiry yet.
- ℹ️ Without a database, the daily caps are only per server instance.

### Checks re-run for this README (commit `689aefc`, no Sarvam credits spent)

| Check | Result |
|---|---|
| `next typegen`, `tsc --noEmit`, `next build`, `eslint .` | ✅ Pass |
| `next build` with empty `DATABASE_URL` and `SARVAM_API_KEY` | ✅ Pass |
| `verify-pipeline.mjs` (Sarvam stand-in, real Postgres) | ✅ 42 / 42 |
| `verify-stateless.mjs` | ✅ 19 / 19 |
| `verify-confusables.mjs` | ✅ 43 / 43 |
| `verify-late-repair.mjs` | ✅ Pass |
| `check-wrapping.mjs` | ✅ 11 / 11 languages |
| `verify-ui.mjs` (offline showcases) | ✅ 4 / 4: both endings, 11 languages, 0 API calls |
| Showcase audio manifest | ✅ 260 / 260 |

### Results against the real Sarvam API (recorded in `docs/`, not re-run here)

| Measure | Result |
|---|---|
| Typed answers through the Prism branch | 40 / 40, no unsafe answer scored safe |
| Whole story in each language | 11 / 11 in the right script |
| UI stories on a phone-sized screen | 10 / 10 reached an ending |
| Time to first sound (last six UI stories) | Median 4.9 s, worst 12.8 s (target 6 s) |
| Clef agreement at threshold 0.3 | 31 / 37, **AI-made labels**, so the threshold is provisional |

---

## ✦ 11. Data Model

### Network contracts — `src/lib/contracts.ts`

| Type | Key fields |
|---|---|
| `Story` | `id`, `mode` (`open` \| `drill`), `language`, `title`, `brief`, `palette`, `entities` (1–8), `question` |
| `Entity` | `id`, `name`, `nameLocal`, `assetId`, `hero` |
| `Scene` | `slot`, `backdrop`, `place[]`, `focus?`, `lines[]`, `sourcePath?`, `noConsequence` |
| `Asset` | `w`, `h`, `parts[]` (shapes + motion), `face?`, `reviewed` |
| `Extraction` | `page` (aspect, blocks with boxes), `rules[]` (up to 12) |

- **Slots:** `scene-1`, `scene-2`, `scene-3`, `question`, `ending-1`, `ending-2`
- **Backdrops:** stage, bazaar, slope, fair, rain, home, rooftop, workshop
- **Shapes:** path, circle, ellipse, rect · **Motions:** idle, sway, spin, swing, bob, blink

### Database — `src/db/schema.ts`

| Table | Columns | Purpose |
|---|---|---|
| `rm_sessions` | `id`, `data` (jsonb), `created_at` | Frozen plan and progress of each story |
| `rm_cache` | `hash`, `kind`, `value` (jsonb), `approved`, `created_at` | Plans, drawings, voices, translations. Approved rows are never overwritten |
| `rm_usage` | `day`, `scope`, `stories`, `credits` | Daily quota |

The cache key is a SHA-256 of model, version, parameters and input.

### On the device

| Store | Contents |
|---|---|
| IndexedDB `rangmanch` | Newest 10 finished open stories: story, scenes, drawings, voices. Never recordings, transcripts, pages or drills |
| `localStorage` | Settings, optional visitor key, a random session secret |

---

## ✦ 12. User Guide

### A story

1. **Tap "Speak"** (or use the **Type** tab). No language dropdown.
2. A **title card** sketches in with the cleaned-up brief.
3. **Heroes draw themselves** and scene 1 plays with voice.
4. Scenes 2 and 3 play, then a **character asks a question**.
5. **Answer** by voice, or tap one of the two buttons (their order is shuffled and they look the same).
6. A **safe or unsafe ending** plays. Choose *Watch again* to try the other choice.
7. **Switch language** from the language button. Saved replays stay in the language they were made in.

### A safety drill

1. Open **Safety drill** (`/drill`), then upload one page or use the sample.
2. Optionally say which language the page is in.
3. Check the rules that were read, then make the drill.
4. Watch, answer, and open the **source drawer** to see which rule a scene came from.

With no key at all, the drill shows the sample page. Uploading your own page for live reading needs a key.

### Screens

| Route | Screen |
|---|---|
| `/` | Home: hero, composer, how to play, gallery, drill |
| `/story/new` | Stage, live generation |
| `/story/[id]` | Replay of a story saved on this device |
| `/showcase/[slug]` | Finished showcase |
| `/drill` | Safety drill workspace, paper theme |

How it works, Help, Limitations, Privacy, Settings and Recent stories are dialogs.

### Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `R` | Replay scene |
| `M` | Mute |
| `C` | Captions |
| `F` | Full screen |
| `Ctrl / ⌘ + B` | Open or close the sidebar rail |
| `Ctrl / ⌘ + Enter` | Create, while typing |

### Tips

Name one or two characters, say where they are, and give them a small problem. Animals and objects draw better than real people.

**Your own key:** press **Add Sarvam key** at the top of the home page. Get one at [dashboard.sarvam.ai](https://dashboard.sarvam.ai).

---

## ✦ 13. Local Development

**Requirements:** Node.js 20.9 or newer. PostgreSQL is optional for running and required for `verify-pipeline.mjs`.

```bash
# 1. Clone & install
git clone https://github.com/pmrinal2005/RangManch.git
cd RangManch
npm install

# 2. Configure
cp .env.example .env.local      # add SARVAM_API_KEY; set or clear DATABASE_URL

# 3. Develop
npm run dev                     # http://localhost:3000

# 4. Production
npm run build && npm run start

# 5. Quality
npm run typecheck
npm run lint
```

Tables are created on first use, so no migration step is needed.

### Environment variables

| Variable | Use |
|---|---|
| `SARVAM_API_KEY` | Server-only. Live stories for every visitor, within the daily caps |
| `DATABASE_URL` | Recommended. Postgres for sessions, cache and quota (Supabase: **transaction pooler** string) |
| `SESSION_SECRET` | Optional. Fallback secret for browser-held sessions when a request carries none |
| `DAILY_CREDIT_CAP` | Credits per day across all visitors. Default 60 |
| `DRAW_MODEL` | Default `deepseekv4.1-flash-1214` |
| `DRAW_MODE` | `library` uses reviewed library art for heroes instead of generating them |
| `STORY_MODEL` | Default `sarvam-105b-conversations` |
| `CLEF_PASS_THRESHOLD` | Default 0.3 (provisional) |
| `SARVAM_BASE_URL` | Testing only: point the app at a local stand-in |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_FEEDBACK_URL` | Optional |

### Rehearsing states

`?fixture=peacock|elephant|kite|spill` forces one story, skips the daily limit and plays a scripted reply to a spoken answer. Add `&sim=` with one or more of these, separated by commas. Both last until the page is reloaded without them.

| sim | What it rehearses |
|---|---|
| `429` `402` `422` `503` `503-hard` `spine` | Server errors |
| `unsuitable` | Idea turned down |
| `slow-hero` `slow-scene` | Late drawing, late scene |
| `asset` `asset-once` `clef` | Broken drawing, repaired drawing, failed blind test |
| `voice` `translate` `extract` `no-rules` | Service failures, a page without rules |
| `unclear` `say-unsafe` | Spoken answers |

Timings are logged to the browser console with the prefix `[rangmanch]`.

### Free checks

```bash
npm run build
node scripts/verify-pipeline.mjs      # needs local Postgres + psql; drops and recreates database rm_verify
node scripts/verify-stateless.mjs
node scripts/verify-confusables.mjs
node scripts/record-showcases.mjs --check

# Browser checks (Playwright is not a project dependency)
npm i --no-save playwright && npx playwright install chromium
node scripts/verify-late-repair.mjs
node scripts/check-wrapping.mjs
npm run start                          # in another terminal
node scripts/verify-ui.mjs http://127.0.0.1:3000     # takes several minutes
node scripts/render-audit-sheets.mjs   # contact sheets for human review in docs/live
```

### Checks that spend credits (need a real key)

| Command | About | Purpose |
|---|---|---|
| `node scripts/smoke.mjs` | under 2 cr | API smoke test |
| `node scripts/test-answers.mjs --yes` | 0.5 cr | Labelled answer suite |
| `node scripts/smoke-languages.mjs --yes` | 2 cr | Story, voice and translation per language |
| `node scripts/live-api.mjs <url>` | 1.5 cr | Full API walk |
| `node scripts/live-languages.mjs <url>` | 5 cr | A story in every language |
| `node scripts/live-drill.mjs <url> <page.png> [lang]` | 2 cr | Drill through Document AI |
| `node scripts/calibrate-clef.mjs draw\|label\|score` | 10 cr | Clef threshold |
| `node scripts/bakeoff/run.mjs --round 1 --yes` | 12 cr (worst 22) | Drawing bake-off; score with `bakeoff/sheet.mjs` |
| `node scripts/verify.mjs <url> <key> --yes` | 40–50 cr | 10-idea gate with timings |
| `IDEAS=scripts/gate30.json node scripts/e2e-ui.mjs <url> --yes` | 150 cr | 30 unseen prompts (server needs `DAILY_CREDIT_CAP=200`) |

### Showcase voices

```bash
node scripts/record-showcases.mjs --check   # lists missing files (free)
node scripts/record-showcases.mjs --yes     # hi en ta bn mr, 260 lines, about 20–25 credits
node scripts/audio-manifest.mjs             # refresh the manifest of files that exist
```

Add `--all` to record all eleven languages (about 45 credits). Commit `public/audio` and `src/fixtures/` changes afterwards.

---

## ✦ 14. Deployment

**Live**: [`https://rangmanchbymrinal.vercel.app/`](https://rangmanchbymrinal.vercel.app/)

### Current state of the live site (checked while writing this README)

| Probe | Result |
|---|---|
| `GET /api/health` | `{"ok":true,"database":"missing","serverKey":false}` |
| `POST /api/status` without a visitor key | `"sample": true` |
| Showcase pages and audio sampled, `/drill` | HTTP 200 |

So showcases work for everyone, and new live stories need the visitor's own key until the variables below are set.

### Deploy to Vercel

1. Import the repository. `vercel.json` sets the framework, build command, region (`bom1`) and headers.
2. Add `SARVAM_API_KEY` (server-only) and, strongly recommended, `DATABASE_URL` (Supabase **transaction pooler** string).
3. Deploy (or redeploy) with `public/audio` included.
4. Check that `/api/health` shows `"serverKey":true` and `"database":"up"`, and that `POST /api/status` with `{}` returns `"sample":false`.

### What `vercel.json` does

| Setting | Value |
|---|---|
| Framework / build | `nextjs` / `next build` |
| Region | `bom1` (Mumbai) |
| All paths | Microphone and camera limited to this site, geolocation off, `nosniff`, strict referrer policy |
| `/audio/*` | Cached for one day, stale-while-revalidate for seven |

There is no service worker: showcases keep playing offline in a tab that is already open, but a reload without a network does not work.

---

## ✦ 15. Constraints Compliance Matrix

<div align="center">

| Blueprint constraint | Status | Evidence |
|---|:-:|---|
| Sarvam as the only AI provider | ✅ | All model calls go through `src/server/sarvam.ts` |
| Open story and safety drill modes | ✅ | Home composer and `/drill` |
| Spoken choice changes the story | ✅ | `api/answer` → `api/scenes` endings |
| Model describes, code composes | ✅ | `lib/story/compile.ts` |
| Pure `draw(ctx, story, assets, timeline, tMs)` | ✅ | `lib/render/draw.ts` |
| Audio duration sets scene duration | ✅ | `lib/state/timeline.ts` |
| Draw each asset once and reuse | ✅ | Client asset map + server cache |
| Small client calls, no long server request | ✅ | One route per job; `maxDuration` ≤ 60 s |
| Never a blank stage | ✅ | Title card, held frame, stand-in shapes, captions |
| Server routes own key, validation, quota, cache | ✅ | `server/route.ts`, `server/store.ts` |
| Supabase for cache, audio, usage | ⚠️ Partial | Works with Supabase Postgres; audio is cached as base64 in `rm_cache`, not in file storage. The live site has no database set |
| 4 showcase stories with no API calls | ✅ | Verified offline. With a visitor key, unrecorded languages are voiced live |
| No video generation, chatbot, accounts, payments or finance content | ✅ | None present |
| Free hosting tier | ✅ | Vercel + optional Supabase |
| 800-credit budget | ✅ Guarded | Daily cap of 60 estimated credits; check the Sarvam dashboard for billed usage |
| Drawing quality gate (blind human score) | ❌ Open | Bake-off score is AI-made |
| 30-prompt gate, real phones, 3–5 users | ❌ Open | Only 10 prompts run; no people tested yet |

</div>

---

## ✦ 16. Roadmap & Future Work

**Before submission**
- Set `SARVAM_API_KEY` and `DATABASE_URL` on the live deployment.
- Run the 30-prompt gate (target: 24 recognisable).
- Test microphones on real Android and iOS phones, and with 3 to 5 users.
- Have native speakers check captions, voices and translations.
- Blind-label the Clef calibration set and re-run the drawing bake-off.
- Review drawings and mark them `approved` (see [`docs/live/APPROVAL_CHECKLIST.md`](docs/live/APPROVAL_CHECKLIST.md)).
- Test the drill with photographed safety sheets.

**Quality**
- Improve weak drawings (elephant, buffalo, auto-rickshaw).
- Bring the worst-case time to first sound under 6 s.
- Test the answer branch with a spoken-audio suite, not only typed text.

**Engineering**
- Add a retention job for `rm_sessions` and `rm_cache`.
- Bind live-story `/api/tts` text to the lines stored in the session.
- Add a service worker for true offline reloads.
- Add CI for type check, lint, build and the free verification scripts.
- Set `NEXT_PUBLIC_FEEDBACK_URL`.

---

## ✦ 17. License

No licence file is included in this repository yet, so default copyright applies to the code. Fonts (Urbanist, Noto Sans) come from `@fontsource-variable` packages under the SIL Open Font License.

---

<div align="center">

**Rangmanch** · *रंगमंच — your words, on stage*

Built to be spoken to, honest about what is rough, and never left with a blank stage.

*Sarvam Year-End Hackathon · Open Initiative*

</div>
