# Painted backdrops and true-to-life casts

Everything here is checked against a stand-in for Sarvam (`scripts/mock-sarvam.mjs`).
That proves the plumbing. **It does not show what the live drawing model paints**,
so use the checklist below once a real key is connected.

## How it behaves

### Painted backdrops (creative stories only)

- The writer names each scene's place in plain English (`setting`); the drawing
  model paints it as flat shapes (`/api/backdrop`, prompt in
  `src/server/backdrop-prompt.json`).
- One painting per distinct location, at most **4 per story**
  (`MAX_PAINTINGS`, enforced in the browser and on the server).
- Each bad shape is dropped on its own. Sparse or broken paintings are rejected
  and the built-in preset stays. A rejected location is not retried.
- The opening waits at most **5 seconds** after scene 1 is ready. A later
  painting fades in the next time a scene in that place is shown.
- Each new painting counts **0.3 credits** against `DAILY_CREDIT_CAP`. Cached
  ones count nothing. This is an estimate: check billed usage in the Sarvam dashboard.
- Safety drills, showcases, samples and previously saved stories keep their art.

### Casts (creative stories only)

- Each animal and thing has its own colours: the species guide
  (`src/lib/story/species.ts`), then the model, then the story palette.
  A colour the listener asks for ("a blue elephant") wins.
- Known species have relative stage sizes (elephant > lion > monkey > mango).
- The drawing request names the rest of the cast and asks for a clear difference.
- The blind test offers cast-mates. A drawing fails if a cast-mate scores higher
  than the subject, or the subject scores under 0.8 x `CLEF_PASS_THRESHOLD`.
  **Both numbers are provisional** until checked on live drawings.
- After two failed drawings: a hand-drawn lion, monkey, elephant, tiger, dog,
  rabbit or crow (`src/lib/story/animals.ts`). Other subjects stay a labelled shape.
- People still use the built-in rig.

## What the live host needs

| Setting | Why |
|---|---|
| `SARVAM_API_KEY` | Without it only showcases and visitors' own keys work |
| `DATABASE_URL` | Persistent Postgres (Supabase transaction pooler), so quotas, caches and the backdrop cap hold across server instances |
| `BACKDROP_MODE=preset` | Optional. Switches painted backdrops off. Redeploy to apply; no code change |

`GET /api/health` reports `serverKey`, `database`, `backdrops` and `notes`.

## Live smoke-test checklist (spends credits)

First measure the drawings on their own (about 1.3 credits, worst case 2.2):

```bash
node scripts/bakeoff/run.mjs --cast          # prints the estimate only
node scripts/bakeoff/run.mjs --cast --yes    # spends it
node scripts/bakeoff/sheet.mjs               # blind sheet at http://localhost:4477
```

`sheet.mjs` shows the latest round in `results.json`; the cast check is round 3.

Then, in the app, run these three stories:

- [ ] "a monkey and a lion in a jungle"
- [ ] a village story, for example "a potter in a village whose goat runs away"
- [ ] a night or sea story, for example "a fisherman's cat on a boat at night"

For each, confirm:

- [ ] Characters have distinct silhouettes and natural colours
- [ ] The background fits the story's place
- [ ] Characters read crisply against it, including captions
- [ ] The wait for scene 1 is acceptable (note the seconds; `[rangmanch]` console lines show timings)
- [ ] How often the painting arrives for scene 1, and how often later
- [ ] A wide (16:9) replay and a comic or video export show the same backdrop

If paintings are often late, slow or poor, set `BACKDROP_MODE=preset`.

## Free checks

```bash
npm run build
node scripts/verify-visuals.mjs      # units + API, needs local Postgres
node scripts/verify-visuals-ui.mjs   # real browser, needs Playwright
```
