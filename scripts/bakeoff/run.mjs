// Drawing bake-off. Prints the estimate and does nothing without --yes.
//   node scripts/bakeoff/run.mjs --round 1 --yes
//   node scripts/bakeoff/run.mjs --round 2 --finalists sarvam-105b:two,gemma4:zero --yes
// Look-alike check of the app's creative-story prompt, colours and species guide:
//   node scripts/bakeoff/run.mjs --cast [--model deepseekv4.1-flash-1214] --yes
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { importTs, sarvam } from "../lib.mjs";

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : "";
};
const prompt = JSON.parse(readFileSync("src/server/drawing-prompt.json", "utf8"));

const MODELS = {
  "sarvam-105b": { reasoning_effort: "none", max_tokens: 4096, in: 10, out: 25 },
  "deepseekv4.1-flash-1214": { reasoning_effort: "none", max_tokens: 4096, in: 14, out: 55 },
  "qwen38-27b": { reasoning_effort: "none", max_tokens: 4096, in: 18, out: 230 },
  gemma4: { max_tokens: 4096, in: 35, out: 90 },
  "glm5.3-flash": { reasoning_effort: "low", max_tokens: 8000, in: 13.5, out: 45 },
};
const SUBJECTS = {
  1: ["peacock", "auto-rickshaw", "pressure cooker", "banyan tree", "elephant riding a bicycle"],
  2: ["sitar", "hand pump", "school building", "crow", "dragon"],
};

// "two" and --cast send exactly what the app sends for a creative story.
const species = await importTs("src/lib/story/species.ts");
const { BACKUP_CAST } = await importTs("src/lib/story/animals.ts");
const SYSTEM = species.subjectSystem(prompt, BACKUP_CAST);
const SCHEMA = species.subjectSchema(prompt.schema);
const CASTS = [
  ["lion", "monkey", "elephant", "mango"],
  ["tiger", "dog", "rabbit", "crow"],
];
const member = (nameEn) => ({ nameEn, kind: nameEn === "mango" ? "object" : "creature", descriptionEn: `a ${nameEn}`, confusablesEn: ["tree", "fish", "house", "kettle"] });

const castRun = process.argv.includes("--cast");
const round = castRun ? 3 : Number(arg("round") || 1);
const castModel = arg("model") || process.env.DRAW_MODEL || "deepseekv4.1-flash-1214";
if (castRun && !MODELS[castModel]) {
  console.error(`Unknown model ${castModel}. Known: ${Object.keys(MODELS).join(", ")}`);
  process.exit(1);
}
const runs = castRun
  ? [[castModel, "two"]]
  : round === 1
    ? Object.keys(MODELS).flatMap((m) => ["zero", "two"].map((mode) => [m, mode]))
    : arg("finalists").split(",").filter(Boolean).map((s) => s.split(":"));
if (round === 2 && (runs.length !== 2 || runs.some(([m, mode]) => !MODELS[m] || !["zero", "two"].includes(mode)))) {
  console.error("Round 2 needs --finalists model:mode,model:mode (mode is zero or two).");
  process.exit(1);
}
const subjects = castRun ? CASTS.flat() : SUBJECTS[round];

let typical = 0;
let worst = 0;
for (const [m, mode] of runs) {
  const tokensIn = mode === "two" ? Math.ceil(SYSTEM.length / 3) + 300 : 1100;
  const c = MODELS[m];
  typical += (subjects.length * (tokensIn * c.in + (c.max_tokens === 8000 ? 4000 : 2000) * c.out)) / 1e6;
  worst += (subjects.length * (tokensIn * c.in + c.max_tokens * c.out)) / 1e6;
}
console.log(`${castRun ? "Cast check" : `Round ${round}`}: ${runs.length * subjects.length} calls, no retries. Estimate ${typical.toFixed(1)} credits (worst case ${worst.toFixed(1)}), at 1 credit = Rs 1.`);
if (!process.argv.includes("--yes")) {
  console.log("Nothing was sent. Add --yes to spend it.");
  process.exit(0);
}

const { toAsset } = await importTs("src/lib/story/drawing.ts");
const file = "scripts/bakeoff/results.json";
const results = (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []).filter((r) => r.round !== round);

for (const [model, mode] of runs) {
  const c = MODELS[model];
  for (const subject of subjects) {
    const mates = castRun ? CASTS.find((list) => list.includes(subject)).filter((n) => n !== subject) : [];
    const request = castRun ? species.drawingRequest(member(subject), mates.map(member)) : `Request: ${subject}`;
    const row = { id: `${round}-${results.length}`, round, model, mode, subject, cast: mates, valid: false, seconds: 0, cost: 0, raw: null, asset: null, error: "" };
    try {
      const r = await sarvam("/v2/chat/completions", {
        json: {
          model,
          messages: [
            { role: "system", content: mode === "two" ? SYSTEM : prompt.rules },
            { role: "user", content: request },
          ],
          max_tokens: c.max_tokens,
          temperature: 0.3,
          response_format: { type: "json_schema", json_schema: { name: "drawing", strict: true, schema: mode === "two" ? SCHEMA : prompt.schema } },
          ...(c.reasoning_effort ? { reasoning_effort: c.reasoning_effort } : {}),
        },
      });
      row.seconds = r.seconds;
      if (!r.ok) throw new Error(`HTTP ${r.status} ${r.body.error?.message ?? ""}`);
      const u = r.body.usage ?? {};
      row.cost = ((u.prompt_tokens ?? 0) * c.in + (u.completion_tokens ?? 0) * c.out) / 1e6;
      const choice = r.body.choices[0];
      if (choice.finish_reason === "length") throw new Error("truncated");
      row.raw = JSON.parse(choice.message.content.replace(/^\s*```(?:json)?|```\s*$/g, ""));
      const colors = mode === "two" ? species.subjectColors({ nameEn: subject }, "", row.raw.colors) : undefined;
      row.asset = { ...toAsset(row.raw, `a${row.id}`, subject), ...(colors ? { colors } : {}) };
      row.valid = true;
    } catch (e) {
      row.error = String(e.message).slice(0, 200);
    }
    results.push(row);
    writeFileSync(file, JSON.stringify(results));
    console.log(`${model} ${mode} ${subject}: ${row.valid ? "ok" : row.error} (${row.seconds.toFixed(1)}s, ${row.cost.toFixed(3)} cr)`);
  }
}
console.log("\nNow run: node scripts/bakeoff/sheet.mjs");
