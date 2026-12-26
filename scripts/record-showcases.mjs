// Records the four showcases with Bulbul v4 Flash into public/audio, once.
// The app then plays them with no API calls. Existing files are skipped.
// Commit public/audio afterwards, or the deployed showcases are silent.
//   node scripts/record-showcases.mjs --check         lists what is missing (free)
//   node scripts/record-showcases.mjs --yes           hi en ta bn mr (about 25 credits)
//   node scripts/record-showcases.mjs --all --yes     all eleven languages (about 45 credits)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { importTs, sarvam } from "./lib.mjs";

/** The app reads this list, so a language is only offered as voiced once it is recorded. */
const VOICED_FILE = "src/fixtures/voiced.json";
const ALL = ["hi", "en", "ta", "bn", "mr", "te", "gu", "kn", "ml", "pa", "or"];
const LANGS = process.argv.includes("--all") ? ALL : JSON.parse(readFileSync(VOICED_FILE, "utf8"));
// Which line each voice reads: N narrator, M man, W woman.
const CAST = {
  peacock: { N: "s1a s2a unsafe1a", M: "s1b s3a q re safe1a unsafe2a", W: "s2b s3b safe2a unsafe1b" },
  elephant: { N: "s1a s2a unsafe1a", M: "s1b s3a q re safe2a unsafe2a", W: "s2b s3b safe1a unsafe1b" },
  kite: { N: "s1a s2a unsafe1a", W: "s2b s3a safe1a unsafe1b", M: "s1b s3b q re safe2a unsafe2a" },
  spill: { N: "s1a unsafe1b", M: "s1b s2b s3b safe1a unsafe2a", W: "s2a s3a q re safe2a unsafe1a" },
};

const { VOICES } = await importTs("src/server/voices.ts");
const jobs = [];
for (const [story, cast] of Object.entries(CAST)) {
  const text = JSON.parse(readFileSync(`src/fixtures/text/${story}.json`, "utf8"));
  for (const lang of LANGS) {
    for (const [role, lines] of Object.entries(cast)) {
      for (const line of lines.split(" ")) {
        const out = `public/audio/${story}/${lang}/${line}.mp3`;
        const words = text[lang][text.order.indexOf(line)];
        if (!words) throw new Error(`${story} ${lang}: no text for ${line}`);
        const set = VOICES[lang];
        const speaker = role === "N" ? set.narrator : role === "M" ? set.male[0] : set.female[0];
        if (!existsSync(out)) jobs.push({ out, words, lang, speaker });
      }
    }
  }
}
if (process.argv.includes("--check")) {
  for (const job of jobs) console.log(job.out);
  console.log(jobs.length ? `${jobs.length} voice files are missing.` : "Every voice file is present.");
  process.exit(jobs.length ? 1 : 0);
}
const chars = jobs.reduce((n, j) => n + j.words.length, 0);
console.log(`${jobs.length} lines to record, ${chars} characters, about ${((chars * 2) / 1000).toFixed(1)} credits.`);
if (!process.argv.includes("--yes")) {
  console.log("Nothing was sent. Add --yes to spend it.");
  process.exit(0);
}

let failed = 0;
for (let i = 0; i < jobs.length; i += 3) {
  await Promise.all(
    jobs.slice(i, i + 3).map(async (job) => {
      for (let attempt = 0; attempt < 4; attempt++) {
        const r = await sarvam("/text-to-speech", {
          json: { text: job.words, language_code: job.lang === "or" ? "od-IN" : `${job.lang}-IN`, model: "bulbul:v4-flash", speaker: job.speaker, output_audio_codec: "mp3", speech_sample_rate: 22050 },
        });
        if (r.ok && r.body.audios?.[0]) {
          mkdirSync(dirname(job.out), { recursive: true });
          writeFileSync(job.out, Buffer.from(r.body.audios[0], "base64"));
          return;
        }
        if (r.status !== 429 && r.status !== 503) {
          console.log(`${job.out}: ${r.status} ${r.body.error?.message ?? ""}`);
          break;
        }
        await new Promise((done) => setTimeout(done, 2000 * (attempt + 1)));
      }
      failed++;
    }),
  );
}
console.log(`Done. ${jobs.length - failed} recorded, ${failed} failed.`);
if (!failed) writeFileSync(VOICED_FILE, `${JSON.stringify(LANGS)}\n`);
process.exit(failed ? 1 : 0);
