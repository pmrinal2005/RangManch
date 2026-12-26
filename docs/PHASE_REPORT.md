# Phase 0 and Phase 1 report

Verified against the real Sarvam service on a local production build (26 Dec
2026). Anything not listed as run was not run.

## Phase 0

### Smoke test (`node scripts/smoke.mjs`)

| Check | Result |
|---|---|
| `GET /v2/models` | All 8 model IDs listed |
| `sarvam-105b` reasoning `"none"` / `null` / omitted | 200 each; 0 / 45 / 56 reasoning tokens. Only `"none"` turns it off |
| Clef with a 256 px PNG | 200, works |
| Prism negation ("I will NOT switch it on") | `noul` 0.02, correct |
| Bulbul v4 Flash | All 52 mapped voices across 11 languages returned 200 |

### Drawing bake-off

Rounds 1 and 2 ran (70 calls including an extra two-example round 2). Images are
in `docs/bakeoff/`.

**Scoring caveat.** The guesses were made by the AI agent that built this, which
had seen the prompts. They were made before model labels were revealed, but this
is not the blind human score the blueprint asks for. Clef scored far lower in
places, partly because the scoring option list included broad words ("animal",
"vehicle"). To re-score yourself: `node scripts/bakeoff/sheet.mjs` (needs the
local `results.json`), or judge the images in `docs/bakeoff/`.

| Model, mode | Round 1 guessed | Round 1 Clef |
|---|---|---|
| deepseekv4.1-flash-1214 zero / two | 5/5, 4/5 | 1/5, 3/5 |
| gemma4 zero / two | 5/5, 3/5 | 1/5, 3/5 |
| glm5.3-flash zero / two | 4/5, 4/5 | 4/5, 2/5 |
| qwen38-27b zero / two | 3/5, 4/5 | 1/5, 4/5 |
| sarvam-105b zero / two | **0/5, 0/5** | 0/5, 0/5 |

| Finalist | Round 2 guessed | Total |
|---|---|---|
| deepseek, two-example (**shipped**) | 4/5 | **8/10, gate passed** |
| deepseek, zero-shot | 3/5 | 8/10 |
| gemma4, two-example / zero-shot | 3/5, 3/5 | 6/10, 8/10 |

`sarvam-105b` had been the provisional default. It is replaced.

## Phase 1: defects found live and fixed

| Defect | Fix |
|---|---|
| Story generation failed: under strict `json_schema`, `sarvam-105b-conversations` loops on whitespace (1 of 12 spines finished) | `json_object` mode, schema in the prompt, zod validation, 3 attempts |
| Time to first sound 12 to 16 s | Curtain no longer waits for Clef and repair; 8 parallel calls instead of 4 |
| People tagged "creature", so not drawn with the human rig | Prompt rule and code backstop |
| Ids like `bus_driver`, hero counts and short confusable lists forced regeneration | Repaired in code |
| English stories showed Hindi or Arabic name tags | English name used |
| Title card title replaced after planning | Card title kept |
| Drill unsafe ending used rule 1, ignoring a stated consequence; invented characters | Ending follows the asked rule; prompt tightened |
| PDF drills showed re-typeset extracted text instead of the page | Page 1 drawn in the browser (`pdfjs-dist`) |
| Showcases silent (audio never committed; live site returns 404) | 260 lines recorded with Bulbul v4 Flash (about 20 credits) |
| Vercel without a database would lose sessions and not enforce caps | Sample mode until `DATABASE_URL` is set |
| Supabase tables readable over its REST API | Row level security enabled |

### Gate (`scripts/e2e-ui.mjs`, 390 x 844, empty cache)

10 of 10 ideas played to an ending with all drawings (3 spoken through a fake
microphone using synthesised speech, 7 typed). Time to first sound: **median
5.8 s, worst 10.3 s**. Target of 6 s is met at the median only; spoken ideas
took about 7 to 8 s. It varies between runs: a later 3-story run measured
6.1, 8.2 and 9.4 s. A real phone was not used.

### Also run

Spoken answers (safe, unsafe, negation, off-topic) judged correctly; unsuitable
idea rejected; 3-per-IP limit and 60-credit cap return 402; bad key returns 403;
PDF drill end to end; language switch; te, gu, kn, ml, pa, or each generated,
voiced and translated.

## Open items

- A human should score the bake-off and review drawings, then set
  `approved = true` in `rm_cache`.
- A speaker should check captions, voices and translations. One Telugu to
  English translation was clearly wrong.
- Pure digital silence makes Dictate return a filler word. Background noise
  correctly returns nothing.
- `429`, `402` and `503` from Sarvam itself were not triggered live.
- Image (PNG/JPEG) drill upload was not run; PDF was.
- Nothing was deployed. The live site currently has neither a key nor a database.
- No commit or push was made.
