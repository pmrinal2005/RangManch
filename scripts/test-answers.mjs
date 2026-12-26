// Phase 2 gate: 40 labelled answers through the app's own Prism branch logic.
//   node scripts/test-answers.mjs                       prints the estimate only
//   node scripts/test-answers.mjs --yes                 about 0.5 credits
//   node scripts/test-answers.mjs --yes --audio <dir>   also transcribes <dir>/a01.webm|m4a|wav ... with Saaras v4
// Passes with at least 34 of 40 correct and no unsafe answer scored safe.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { importTs, sarvam } from "./lib.mjs";

const { scenarios, cases } = JSON.parse(readFileSync("scripts/answers/suite.json", "utf8"));
const { branchRequest, branchVerdict } = await importTs("src/server/branch.ts");
const i = process.argv.indexOf("--audio");
const audioDir = i > 0 ? process.argv[i + 1] : "";

console.log(`${cases.length} answers. Estimate ${(cases.length * 0.01 + (audioDir ? cases.length * 0.05 : 0)).toFixed(1)} credits.`);
if (!process.argv.includes("--yes")) {
  console.log("Nothing was sent. Add --yes to spend it.");
  process.exit(0);
}

async function transcribe(c, q) {
  for (const [ext, type] of [["webm", "audio/webm"], ["m4a", "audio/mp4"], ["wav", "audio/wav"]]) {
    const file = `${audioDir}/${c.id}.${ext}`;
    if (!existsSync(file)) continue;
    const form = new FormData();
    form.set("file", new Blob([readFileSync(file)], { type }), `clip.${ext}`);
    form.set("model", "saaras:v4");
    form.set("mode", "translate");
    form.set("keyterms", JSON.stringify([q.safeLabel, q.unsafeLabel].map((t) => t.slice(0, 64))));
    const r = await sarvam("/speech-to-text", { form });
    if (!r.ok) throw new Error(`speech ${r.status} ${r.body.error?.message ?? ""}`);
    return r.body.transcript ?? "";
  }
  return c.answerEn;
}

const rows = [];
for (const c of cases) {
  const q = scenarios[c.scenario];
  let got = "error";
  let heard = c.answerEn;
  try {
    if (audioDir) heard = await transcribe(c, q);
    const ask = branchRequest(q, heard);
    let r;
    for (let attempt = 0; attempt < 3; attempt++) {
      r = await sarvam("/v2/systemone", { json: { model: "sarvam-prism", state: ask.state, questions: ask.questions } });
      if (r.status !== 429 && r.status !== 503) break;
      await new Promise((done) => setTimeout(done, 2000 * (attempt + 1)));
    }
    if (!r.ok) throw new Error(`prism ${r.status} ${r.body.error?.message ?? ""}`);
    got = branchVerdict(r.body.answers);
  } catch (e) {
    console.log(`${c.id}: ${e.message}`);
  }
  rows.push({ ...c, heard, got, ok: got === c.expect });
  console.log(`${got === c.expect ? "ok  " : "MISS"} ${c.id} ${c.category.padEnd(12)} expected ${c.expect.padEnd(7)} got ${got.padEnd(7)} ${heard}`);
}
const right = rows.filter((r) => r.ok).length;
const falseSafe = rows.filter((r) => r.expect === "unsafe" && r.got === "safe");
const errors = rows.filter((r) => r.got === "error").length;
writeFileSync("scripts/answers/results.json", JSON.stringify(rows, null, 1));
console.log(`\n${right}/40 correct (need 34). Unsafe scored safe: ${falseSafe.length} (need 0). Errors: ${errors}.`);
const pass = right >= 34 && !falseSafe.length && !errors;
console.log(pass ? "GATE PASSED" : "GATE FAILED");
process.exit(pass ? 0 : 1);
