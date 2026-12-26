// Drawing bake-off. Prints the estimate and does nothing without --yes.
//   node scripts/bakeoff/run.mjs --round 1 --yes
//   node scripts/bakeoff/run.mjs --round 2 --finalists sarvam-105b:two,gemma4:zero --yes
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

const round = Number(arg("round") || 1);
const runs =
  round === 1
    ? Object.keys(MODELS).flatMap((m) => ["zero", "two"].map((mode) => [m, mode]))
    : arg("finalists").split(",").filter(Boolean).map((s) => s.split(":"));
if (round === 2 && (runs.length !== 2 || runs.some(([m, mode]) => !MODELS[m] || !["zero", "two"].includes(mode)))) {
  console.error("Round 2 needs --finalists model:mode,model:mode (mode is zero or two).");
  process.exit(1);
}
const subjects = SUBJECTS[round];

let typical = 0;
let worst = 0;
for (const [m, mode] of runs) {
  const tokensIn = mode === "two" ? 3200 : 1100;
  const c = MODELS[m];
  typical += (subjects.length * (tokensIn * c.in + (c.max_tokens === 8000 ? 4000 : 2000) * c.out)) / 1e6;
  worst += (subjects.length * (tokensIn * c.in + c.max_tokens * c.out)) / 1e6;
}
console.log(`Round ${round}: ${runs.length * subjects.length} calls, no retries. Estimate ${typical.toFixed(1)} credits (worst case ${worst.toFixed(1)}), at 1 credit = Rs 1.`);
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
    const row = { id: `${round}-${results.length}`, round, model, mode, subject, valid: false, seconds: 0, cost: 0, raw: null, asset: null, error: "" };
    try {
      const r = await sarvam("/v2/chat/completions", {
        json: {
          model,
          messages: [
            { role: "system", content: prompt.rules + (mode === "two" ? prompt.examples : "") },
            { role: "user", content: `Request: ${subject}` },
          ],
          max_tokens: c.max_tokens,
          temperature: 0.3,
          response_format: { type: "json_schema", json_schema: { name: "drawing", strict: true, schema: prompt.schema } },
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
      row.asset = toAsset(row.raw, `a${row.id}`, subject);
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
