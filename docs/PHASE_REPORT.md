# Phase 0 and Phase 1 report

**No Sarvam API key was available while building this.** Nothing here has been
run against the real Sarvam service. Where a row says "tested", it was tested
against a local stand-in that imitates the documented response shapes.

## 1. Audit of the original repository

A complete frontend ("Night Stage") with stand-in routes serving four prepared
stories.

```
src/app/            pages: /, /story/new, /story/[id], /showcase/[slug], /drill
src/app/api/        10 routes + health
src/components/     common, drill, home, question, shell, stage
src/lib/            contracts.ts, api.ts, state/, render/, audio/, storage/, story/ (new)
src/server/         (new) live pipeline; sample/ holds the original stand-ins
src/fixtures/       four sample stories and drawings
scripts/            voice-fixtures.py, smoke.mjs, bakeoff/, verify.mjs (new)
```

### Contract mismatches and how they are bridged

| Topic | Frontend | Blueprint / Sarvam | Bridge |
|---|---|---|---|
| Drawings | `w,h`, shapes `t: path/circle/ellipse/rect` | `viewBox`, `polygon`, `anchors` | `lib/story/drawing.ts` |
| Placement | absolute `x,y,scale` | semantic actors and relations | `lib/story/compile.ts` |
| Odia | `or` | `od-IN` | `bcp47()` |
| Session | none; cookie quota | frozen spine, DB quota | `server/store.ts` |
| Question | composed scene with `lineId "q"` | spine field | `server/story.ts` |

### Found in the repository

- `public/audio` is **not committed**. Showcases play with captions only, and
  the browser logs 404s for the missing files.

## 2. Checked against docs.sarvam.ai (read while building)

- Model IDs listed: `sarvam-105b`, `sarvam-105b-conversations`, `sarvam-prism`,
  `clef`, `deepseekv4.1-flash-1214`, `qwen38-27b`, `gemma4`, `glm5.3-flash`.
- Reasoning: the docs say `"none"` disables it on `sarvam-105b`, and the
  conversations variant never reasons.
- Clef takes base64 data URIs in `images`.
- Bulbul v4 Flash: persona IDs such as `ritu_hi_conversation`; v3 names are
  invalid on v4. The voice catalog has personas for all 11 codes, while another
  page says nine languages have dedicated ones. Punjabi has only four personas,
  Bengali and Gujarati three each.
- Dictate is `POST /v2/dictate`; Extract is `POST /doc-ai/v1/job/extract`,
  asynchronous; translation uses `sarvam-translate:v1`.

## 3. Checklist status

| Item | Status |
|---|---|
| 0A audit | Done (above) |
| 0A live models, reasoning test, Clef test, voice check | **Not run** (no key). `node scripts/smoke.mjs` does all four |
| 0B prompt, runner, blind contact sheet | Written. Dry run and page serving tested; no model calls made |
| 0B round 1, round 2, gate | **Not run.** Needs a key and a human scorer. Estimate for round 1: 11.7 credits, worst 21.9 |
| 0C sessions, cache with approval flag, quota, error handling | Done; quota tested (3 stories, then 402) |
| 0 exit: commit pushed | **Not done**: no push access from the build sandbox |
| 1A idea intake, suitability, language, sample notices | Done, tested with stand-in |
| 1B spine, scenes, endings, layout compiler, validation | Done, tested with stand-in; all 8 relations and cycle breaking checked |
| 1C rig, reviewed equipment, generation, validation, repair | Done, tested with stand-in |
| 1D voices, caption fallback, live status | Done, tested with stand-in |
| 1E 10 ideas, 8 complete, time to first sound | **Not measured.** `node scripts/verify.mjs <url> <key> --yes` |
| Bring-your-own-key pill | Done, tested in a headless browser |
| Safety drill (blueprint section 9) | Done, tested with stand-in. A person must still compare rules with the page |

## 4. Choices and departures

- **Drawing model:** `sarvam-105b` is a provisional default (lowest listed price
  among the bake-off models). It is not a bake-off result.
- **Supabase** is used as plain Postgres through Drizzle, not the Supabase SDK.
  Audio is cached as base64 in the same database.
- **Own key:** skips the per-IP and daily credit caps, since the credits are the
  visitor's.
- **Scene 1** comes from Call A; B1 and B2 start in parallel once it is served.
- **Credit reservations** are estimates per call, not metered usage.

## 5. Known risks

- Time to first sound may exceed 6 s: suitability, title, spine and voice run in
  sequence, and the curtain waits up to 10 s for hero drawings.
- The Extract result mapping follows the documented shape but is the least
  certain integration until a real page is read.
- Voice gender was inferred from persona names.
- Scripted translations of "Stop, check the rule" need a speaker's check.

## 6. What to do next

1. `node scripts/smoke.mjs`
2. Run the bake-off, score it, set `DRAW_MODEL` (or `DRAW_MODE=library`).
3. Deploy, then run `scripts/verify.mjs` and try ten spoken ideas on a phone.
4. Approve good drawings in `rm_cache`.
