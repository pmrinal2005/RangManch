// Records the four showcases with Bulbul v4 Flash into public/audio, once.
// The app then plays them with no API calls. Existing files are skipped.
//   node scripts/record-showcases.mjs --yes      (about 25 credits)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { importTs, sarvam } from "./lib.mjs";

/** Keep in step with VOICED in src/fixtures/stories.ts. */
const LANGS = ["hi", "en", "ta", "bn", "mr"];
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
          json: { text: job.words, language_code: `${job.lang}-IN`, model: "bulbul:v4-flash", speaker: job.speaker, output_audio_codec: "mp3", speech_sample_rate: 22050 },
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
