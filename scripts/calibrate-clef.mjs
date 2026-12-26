// Tunes the blind-test threshold on 30 hand-labelled drawings.
//   node scripts/calibrate-clef.mjs draw --yes    draws 30 subjects (about 8 credits)
//   node scripts/calibrate-clef.mjs label         you mark each at http://localhost:4478 (free)
//   node scripts/calibrate-clef.mjs score --yes   Clef on all 30, sweeps thresholds (under 2 credits)
// Then set CLEF_PASS_THRESHOLD to the printed value.
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { importTs, sarvam, transpile } from "./lib.mjs";

const DIR = "scripts/calibration";
const DRAWINGS = `${DIR}/drawings.json`;
const LABELS = `${DIR}/labels.json`;
const load = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const step = process.argv[2];
const yes = process.argv.includes("--yes");
const need = (what) => {
  if (yes) return;
  console.log(`${what} Nothing was sent. Add --yes to spend it.`);
  process.exit(0);
};

if (step === "draw") {
  const subjects = load(`${DIR}/subjects.json`, []);
  const have = load(DRAWINGS, []);
  const todo = subjects.filter((s) => !have.some((h) => h.name === s.name && h.asset));
  need(`${todo.length} drawings, about ${(todo.length * 0.25).toFixed(1)} credits.`);
  const prompt = JSON.parse(readFileSync("src/server/drawing-prompt.json", "utf8"));
  const { toAsset } = await importTs("src/lib/story/drawing.ts");
  const model = process.env.DRAW_MODEL || "deepseekv4.1-flash-1214";
  for (const s of todo) {
    let asset = null;
    try {
      const r = await sarvam("/v2/chat/completions", {
        json: {
          model,
          messages: [
            { role: "system", content: prompt.rules + prompt.examples },
            { role: "user", content: `Request: ${s.name}. It must not be mistaken for: ${s.confusables.join(", ")}.` },
          ],
          max_tokens: 4096,
          temperature: 0.3,
          response_format: { type: "json_schema", json_schema: { name: "drawing", strict: true, schema: prompt.schema } },
          reasoning_effort: "none",
        },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const choice = r.body.choices[0];
      if (choice.finish_reason === "length") throw new Error("truncated");
      asset = toAsset(JSON.parse(choice.message.content.replace(/^\s*```(?:json)?|```\s*$/g, "")), "a", s.name);
    } catch (e) {
      console.log(`${s.name}: ${e.message}`);
    }
    have.splice(0, have.length, ...have.filter((h) => h.name !== s.name), { ...s, asset });
    writeFileSync(DRAWINGS, JSON.stringify(have));
    console.log(`${s.name}: ${asset ? "drawn" : "failed"}`);
  }
} else if (step === "label") {
  const items = load(DRAWINGS, []).filter((d) => d.asset);
  const embed = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
  const palette = { primary: "#1F8A8C", secondary: "#F2A03D", accent: "#D9456F", sky: "#BFE3F2", ground: "#B98352", ink: "#2A1B3D", light: "#FFF8EA" };
  const page = () => `<!doctype html><meta charset="utf-8"><title>Label drawings</title>
<style>body{font:15px system-ui;margin:20px;background:#eee}#g{display:grid;grid-template-columns:repeat(auto-fill,280px);gap:14px}.c{background:#fff;padding:12px;border-radius:12px}canvas{width:256px;height:256px;border:1px solid #ccc}button{margin:6px 6px 0 0;padding:6px 10px}.on{background:#1f8a8c;color:#fff}</style>
<h1>Does each drawing read as the word under it?</h1><p>Each click saves.</p><div id="g"></div>
<script type="module">
import { prepareAsset } from "/m/render/sketch.ts";
import { drawAssetSquare } from "/m/render/draw.ts";
for (const item of ${embed(items)}) {
  const box = document.createElement("div"); box.className = "c";
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256;
  const name = document.createElement("p"); name.textContent = item.name;
  box.append(canvas, name); document.getElementById("g").append(box);
  drawAssetSquare(canvas.getContext("2d"), prepareAsset(item.asset), ${embed(palette)}, { background: "#ffffff" });
  for (const [text, yes] of [["Yes, recognisable", true], ["No", false]]) {
    const b = document.createElement("button"); b.textContent = text;
    b.onclick = async () => {
      await fetch("/label", { method: "POST", body: JSON.stringify({ name: item.name, yes, png: canvas.toDataURL("image/png") }) });
      box.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    };
    box.append(b);
  }
}
</script>`;
  createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const send = (type, body) => res.writeHead(200, { "content-type": type }).end(body);
    if (url.pathname === "/") return send("text/html; charset=utf-8", page());
    if (url.pathname.startsWith("/m/")) {
      const path = normalize(url.pathname.slice(3));
      if (path.startsWith("..") || !path.endsWith(".ts")) return res.writeHead(404).end();
      return send("text/javascript", transpile(join("src/lib", path)));
    }
    if (url.pathname === "/label" && req.method === "POST") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const row = JSON.parse(Buffer.concat(chunks));
        writeFileSync(LABELS, JSON.stringify([...load(LABELS, []).filter((l) => l.name !== row.name), row]));
        send("text/plain", "saved");
      });
      return;
    }
    res.writeHead(404).end();
  }).listen(4478, "127.0.0.1", () => console.log(`Label ${items.length} drawings at http://localhost:4478`));
} else if (step === "score") {
  const labels = load(LABELS, []);
  const subjects = load(`${DIR}/subjects.json`, []);
  if (labels.length < 30) console.log(`Only ${labels.length} of 30 drawings are labelled.`);
  need(`${labels.length} Clef calls, about ${(labels.length * 0.05).toFixed(1)} credits.`);
  const { CLEF_STATE, clefOptions, clefQuestions, clefResult } = await importTs("src/server/clef.ts");
  const rows = [];
  for (const l of labels) {
    const s = subjects.find((x) => x.name === l.name);
    const options = clefOptions(s.name, s.confusables);
    const r = await sarvam("/v2/systemone", { json: { model: "clef", state: CLEF_STATE, questions: clefQuestions(options), images: [l.png] } });
    if (!r.ok) {
      console.log(`${l.name}: Clef ${r.status} ${r.body.error?.message ?? ""}`);
      continue;
    }
    const { pTarget, top } = clefResult(r.body.answers?.what, options, s.name, 0.6);
    rows.push({ name: l.name, human: l.yes, pTarget, top });
    console.log(`${l.name.padEnd(20)} human ${l.yes ? "yes" : "no "}  P(target) ${pTarget.toFixed(2)}  top ${top}`);
  }
  if (!rows.length) process.exit(1);
  let best = null;
  console.log("\nthreshold  agrees  false-pass  false-fail");
  for (let t = 0.3; t <= 0.851; t += 0.05) {
    const agree = rows.filter((r) => r.pTarget >= t === r.human).length;
    const falsePass = rows.filter((r) => r.pTarget >= t && !r.human).length;
    const falseFail = rows.filter((r) => r.pTarget < t && r.human).length;
    console.log(`${t.toFixed(2)}       ${String(agree).padEnd(8)}${String(falsePass).padEnd(12)}${falseFail}`);
    // Most agreement; then fewer bad drawings let through; then closest to 0.6.
    const score = [agree, -falsePass, -Math.abs(t - 0.6)];
    if (!best || score.some((v, i) => v > best.score[i] && score.slice(0, i).every((x, j) => x === best.score[j]))) best = { t, score };
  }
  writeFileSync(`${DIR}/results.json`, JSON.stringify(rows, null, 1));
  console.log(`\nSet CLEF_PASS_THRESHOLD=${best.t.toFixed(2)} (agrees on ${best.score[0]}/${rows.length}).`);
} else {
  console.log("Usage: node scripts/calibrate-clef.mjs draw|label|score [--yes]");
}
