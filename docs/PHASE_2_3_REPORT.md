# Phase 2 and Phase 3 report

No Sarvam key was available while this work was done. **No live Sarvam call was
made and 0 credits were spent.** "Stand-in" below means a production build with
real Postgres and a local imitation of the Sarvam API
(`scripts/verify-pipeline.mjs`): it proves what the app sends and how it treats
replies, not how good the models are.

Status words: **Verified** (run here), **Built, not run live**, **Not done**.

## Phase 2

| Item | Status | Evidence or what is left |
|---|---|---|
| Live Clef check: target, 4 look-alikes, unrecognisable, shuffled | Verified (stand-in) | Fixed: the target could appear twice among the options |
| Pass at 0.6, record the top wrong guess, one repair | Verified (stand-in) | Server now allows one repair per drawing per session |
| Browser PNG verdicts stay in the session | Verified (stand-in) | Fixed: a repair prompted by a PNG overwrote the shared drawing cache |
| 10 s hero deadline, labelled shape, late swap | Verified (sample server, browser) | Hero 14 s late: curtain at 11.3 s from submit, about 10 s after the drawings were requested; the drawing arrived during play |
| Minor props skip Clef | Verified (stand-in) | |
| Late repairs only in later scenes | Built, not observed | Code path reviewed only |
| **Calibration on 30 hand-labelled drawings** | **Not done** | `scripts/calibrate-clef.mjs`; needs your key and your eyes |
| Buttons direct; `saaras:v4` translate over multipart | Verified (stand-in) | |
| Keyterms trimmed, deduplicated, 50 and 64 limits, one JSON field | Verified (stand-in) | |
| Prism branch, 0.80, re-ask once, then buttons | Verified (stand-in) | Added: a second yes/no question can withdraw a "safe" verdict, never create one |
| Mic after tap, codec suffix stripped, 25 s stop, nothing stored | Verified in code and stand-in | Fixed: a suspended level meter (possible on iOS) would discard every recording |
| Mobile microphone on real browsers | **Not done** | Needs real phones |
| **40-answer suite, 34 of 40, 0 unsafe as safe** | **Not run: gate not passed yet** | `scripts/test-answers.mjs` (about 0.5 credits) |
| Quota exhaustion goes to Showcase Mode | Verified (stand-in and browser) | Fixed for spoken answers, language switch, drill upload |

## Phase 3

| Item | Status | Evidence or what is left |
|---|---|---|
| Sarvam Translate for story, names, question, labels, scenes; IDs and layout kept | Verified (stand-in) | English names come from the plan, not from translation |
| Cached versions, no repeat calls | Verified (stand-in) | |
| Translation drift | Built, not run live | Prism checks each new line; a failed one is redone with `mayura:v1`; lines that still fail are not shared |
| Smoke test of 11 languages: story, voice | **Not done** | `scripts/smoke-languages.mjs` (about 2 credits) |
| Caption wrapping, 11 languages, 360 px | Verified (browser) | Long Tamil lines covered the speaker; type now steps down past 4 rows (Tamil worst case 5) |
| Document AI Extract, basic, page and box kept | Verified (stand-in) | Added: `region_norm` fallback, consequence boxes, optional page language |
| Drill uses only page facts, scenes link to their box | Verified (stand-in) | Fixed: scenes 2-3 and endings never received the rules and all cited rule 1 |
| No stated consequence: "Stop, check the rule" and the instruction | Verified (stand-in) | Long rules are no longer cut at 220 characters |
| Prism faithfulness check on drill lines | Verified (stand-in) | Now also covers question, re-ask, title, brief; answers are judged against the verbatim rule |
| Safety equipment only reviewed drawings; label shown | Verified in code; label seen in browser | More gear names are blocked from generation |
| Compare extracted text with page crops on real sheets | **Not done** | Needs your key and a person |
| Bulbul showcase script (Piper replaced) | Built, not run live | |
| **Commit showcase audio** | **Not done** | 260 files missing from the repository; showcases are silent |
| Mark showcase drawings approved; native speaker check | **Not done** | Needs people |
| Showcases offline: both endings, language switching | Verified (browser) | 4 of 4, 11 languages, 0 API calls, captions only. Offline means after the home page has loaded; a reload with no network is not supported |
| **30 unseen prompts, 24 recognisable** | **Not run** | `scripts/gate30.json` and `scripts/e2e-ui.mjs` |
| **3 to 5 real users** | **Not done** | |
| Feedback form URL | Wired, value missing | Set `NEXT_PUBLIC_FEEDBACK_URL` and redeploy |
| Commit both phases | **Not done** | Nothing was committed or pushed |

## Where earlier notes and the repository disagree

- "260 showcase lines recorded": no audio file is in git.
- Bake-off images "in `docs/bakeoff/`": the folder is not in git. The 8 of 10
  drawing score is also not a blind human score, so the gate stays unproven.
- The live site returned 500 on `/api/health`, `sample: true` on `/api/status`,
  and 404 for showcase audio when checked during this work.

## Not addressed

Time to first sound (earlier median 5.8 s against a 6 s target). The language
switch now makes one extra Prism call, so a first switch is slightly slower.
