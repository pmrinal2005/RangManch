// Lists the showcase voice files that are really in public/audio, so the app only
// ever asks for a recording that exists. Run after record-showcases.mjs, and
// before every build that ships audio.
//   node scripts/audio-manifest.mjs          writes src/fixtures/audio-manifest.json
//   node scripts/audio-manifest.mjs --check  fails if the manifest is stale
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { importTs } from "./lib.mjs";

const { CAST } = await importTs("src/fixtures/cast.ts");
const OUT = "src/fixtures/audio-manifest.json";
const voiced = JSON.parse(readFileSync("src/fixtures/voiced.json", "utf8"));

const manifest = {};
let present = 0;
let expected = 0;
const missing = [];
for (const [story, cast] of Object.entries(CAST)) {
  manifest[story] = {};
  for (const lang of voiced) {
    const lines = Object.values(cast).flatMap((list) => list.split(" "));
    const have = [];
    for (const line of lines) {
      expected++;
      const file = `public/audio/${story}/${lang}/${line}.mp3`;
      if (existsSync(file)) {
        have.push(line);
        present++;
      } else missing.push(`${story}/${lang}/${line}`);
    }
    if (have.length) manifest[story][lang] = have;
  }
}

const next = `${JSON.stringify(manifest, null, 1)}\n`;
const same = existsSync(OUT) && readFileSync(OUT, "utf8") === next;
if (process.argv.includes("--check")) {
  if (!same) {
    console.error("src/fixtures/audio-manifest.json is stale. Run: node scripts/audio-manifest.mjs");
    process.exit(1);
  }
  console.log(`Manifest is current: ${present}/${expected} recordings.`);
  process.exit(0);
}
writeFileSync(OUT, next);
console.log(`Manifest written: ${present}/${expected} recordings in public/audio.`);
if (missing.length) console.log(`${missing.length} missing, for example ${missing.slice(0, 3).join(", ")}. Run node scripts/record-showcases.mjs --yes.`);
