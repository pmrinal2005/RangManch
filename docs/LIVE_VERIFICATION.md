# Live verification against the real Sarvam API

Run on a production build with real Postgres. Spend was about 100 credits (the
app's own ledger reserved 64.7; direct scripts, mostly showcase audio and Clef
calibration, account for the rest). Check the dashboard for the billed figure.

## Passed

| Check | Result |
|---|---|
| Model IDs on `/v2/models` | All 8 listed |
| `reasoning_effort` | Only `"none"` gives zero reasoning on `sarvam-105b` |
| Clef with a base64 PNG | 200 |
| 40-answer suite (typed text into the Prism branch) | 40/40, 0 unsafe scored safe |
| Spoken answer through the browser mic (WebM/Opus, a negation) | Transcribed exactly, judged safe |
| Whole story in each of 11 languages | 11/11 in the right script |
| Stories through the UI, phone-sized screen | 10/10 played to an ending |
| Showcases offline | 4/4: both endings, 11 languages, 0 API calls |
| Caption wrapping | 11/11 scripts |
| Document AI Extract, English and Hindi test sheets | Rules word for word, boxes present |
| Bad visitor key | Rejected with `badKey` |
| Showcase audio | 260 files recorded into `public/audio` |

Time to first sound over the last six UI stories: median 4.9 s, worst 12.8 s
(target 6 s). The four before them: 6.0 to 7.9 s.

## Bugs found live (the stand-in could not catch them) and fixed

| Bug | Evidence | Fix |
|---|---|---|
| Translation check rejected correct translations | 5 of 8 correct lines rejected | New instruction: 14/14 on a labelled probe |
| Drill grounding check rewrote valid lines, including the page's own consequence | Scored 0.06 | New instruction: 16/16; question checked two ways |
| Same rule line shown twice in a drill scene | Seen in Hindi drill | Duplicates removed |
| Drill endings invented injuries, then got replaced | "slips" | Drill prompt forbids unstated injuries |
| Tamil story with English question and buttons | Seen in the UI | Script check on question and every line |
| Clef threshold 0.6 failed 10 of 28 readable drawings | 30-drawing calibration | Default 0.3 (19/30 to 22/30 agreement) |
| Look-alike "puppy" offered against "dog" | Clef chose "puppy" | Prompt forbids synonyms; containing names filtered |
| Repair told the model its peacock was mistaken for "peacock" | Session data | Separate wording for a weak correct match |
| Buttons did not answer the question asked | Seen in the UI | Prompt tightened |
| Folk tale idea rejected as unsuitable | 0.44 | Clearer instruction: 0.92; unsafe ideas stay under 0.1 |
| Paid retries for a wrong asker or an extra scene | Server log | Repaired in code |
| Tamil language switch took 16 s | Timed | 8 parallel calls instead of 4: 4 s on the next story |

## Not done

- **Calibration labels are AI-made, not hand-labelled.** Re-label with `node scripts/calibrate-clef.mjs label`.
- 30-prompt gate (about 150 credits). Only 10 were run.
- Real phones, 3 to 5 real users, native-speaker check of the showcase voices.
- Marking showcase drawings approved after human review.
- Comparing extract boxes with crops of real (photographed) safety sheets.
- Weak drawings remain: elephant, buffalo, auto-rickshaw.

## The live deployment (checked before these changes)

`/api/health` returned 500, `/api/status` returned `"sample": true`, and showcase
audio returned 404. Set `SARVAM_API_KEY` and `DATABASE_URL` (Supabase
transaction pooler string) in Vercel, then deploy this code with `public/audio`.

## Re-running

```
node scripts/live-api.mjs <url>                     about 1.5 credits
node scripts/live-languages.mjs <url>               about 5 credits
node scripts/live-drill.mjs <url> <page.png> [lang] about 2 credits
```

## Audit correction and second live run

Corrections to the text above:

- The 260 showcase voice files were never committed. They have now been recorded
  again into `public/audio` (260 of 260, see `docs/live/audio-integrity.json`).
- "Showcases offline" means a tab that is already open. There is no service worker.
- The first Clef calibration kept no drawings and had only two negatives.
- The bake-off images and raw results are not in git, so "8 of 10" is unverified.
- Typed ideas could show a sample story (Vercel without `DATABASE_URL`, or no
  key). Fixed; see `scripts/verify-stateless.mjs`.

Results against the real API with a server key:

| Check | Result |
|---|---|
| Typed idea in the dashboard, Vercel mode, no database (English, Hindi) | 2 of 2 new stories, played to an ending, no errors |
| API walk with voice, story, translation (`live-api.mjs`) | All steps passed |
| Whole story in 11 languages (`live-languages.mjs`) | 11 of 11 |
| 40-answer branch suite (typed text) | 40 of 40, 0 unsafe scored safe |
| Safety drill through Document AI (generated test sheet) | Rules verbatim with boxes, consequence attached |
| Clef calibration, 30 new drawings + 10 broken (n=37 without examples) | 31 of 37 at 0.3: TP 20, FP 2, TN 11, FN 4 |

The calibration labels are AI-made: names hidden, but the labeller knew the
subject list. Excluding the broken fragments leaves only 4 negatives, so 0.3
stays provisional.

Still needs people: blind human labels, the bake-off gate, listening to the
voices, real phones (mic, iOS), real photographed safety sheets, 3 to 5 users,
and the 30-prompt gate (about 150 credits).
