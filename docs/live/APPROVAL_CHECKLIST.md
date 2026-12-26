# Human sign-off checklist

Nothing here is approved yet. Verdicts below are the AI's reading of the sheets.

## 1. Showcase and drill drawings (`showcase-assets-sheet.png`, `showcase-scenes-sheet.png`)

| Done | Asset | AI reading |
|---|---|---|
| [ ] | peacock, cycle, elephant, umbrella, crow, kite, drum, gloves, goggles, kit | Readable |
| [ ] | meena, kavin, anu, ravi, ravi-geared, farida | Readable; ravi-geared's gloves are easy to miss |
| [ ] | tree | Reads as "tree", not "banyan" |
| [ ] | pole, toolbox | Weak on their own; rely on scene context |
| [ ] | spill, kit label | Check the droplet label does not read as first aid |

## 2. Calibration (the real gate)

1. Guess from `blind-calibration-sheet.png` before opening `blind-calibration-key.md`.
2. `node scripts/calibrate-clef.mjs label --blind` (localhost:4478), then `score --yes` (about 2 credits).
3. Change `CLEF_PASS_THRESHOLD` only after reading the confusion table.

## 3. Shared cache

After reviewing a generated drawing, approve that one row yourself:

```sql
update rm_cache set approved = true where kind = 'drawing' and hash = '<hash you reviewed>';
```

## 4. Weak heroes

Elephant still scores about 0.2 on Clef. Decide whether the reviewed fixture elephant
should always be used, and whether to commission buffalo, auto-rickshaw and banyan art.

## 5. Also open

- [ ] A native speaker listens to `public/audio` (hi, en, ta, bn, mr).
- [ ] Bake-off re-run and blind-scored (`scripts/bakeoff/run.mjs`, `sheet.mjs`).
- [ ] Real Android and iOS microphones; 3 to 5 users.
- [ ] Extract boxes compared with crops of photographed safety sheets.
