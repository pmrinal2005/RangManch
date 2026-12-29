// Blind contact sheet on http://localhost:4477, drawn by the app's own renderer.
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { importTs, sarvam, transpile } from "../lib.mjs";

const { castOptions } = await importTs("src/server/clef.ts");

const RESULTS = "scripts/bakeoff/results.json";
const GUESSES = "scripts/bakeoff/guesses.json";
const load = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const PALETTE = { primary: "#1F8A8C", secondary: "#F2A03D", accent: "#D9456F", sky: "#BFE3F2", ground: "#B98352", ink: "#2A1B3D", light: "#FFF8EA" };
// Every "<" is escaped, so model text can never close the script tag.
const embed = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

function page() {
  const rows = load(RESULTS, []);
  const round = Math.max(1, ...rows.map((r) => r.round));
  // Only an opaque id and the drawing reach the browser: no model, mode or subject.
  const cells = shuffle(rows.filter((r) => r.round === round)).map((r) => ({ id: r.id, asset: r.asset }));
  return `<!doctype html><meta charset="utf-8"><title>Bake-off, round ${round}</title>
<style>body{font:15px system-ui;margin:20px;background:#eee}#g{display:grid;grid-template-columns:repeat(auto-fill,280px);gap:14px}.c{background:#fff;padding:12px;border-radius:12px}canvas{width:256px;height:256px;border:1px solid #ccc}input{width:250px;padding:6px}button{margin:6px 4px 0 0;padding:6px 10px}</style>
<h1>Round ${round}: what is each drawing?</h1><p>Type a guess for every cell (leave empty if unrecognisable), then reveal.</p>
<div id="g"></div><p><button id="reveal">Save guesses and reveal answers</button></p><div id="out"></div>
<script type="module">
import { prepareAsset } from "/m/render/sketch.ts";
import { drawAssetSquare } from "/m/render/draw.ts";
const cells = ${embed(cells)}, palette = ${embed(PALETTE)}, round = ${round};
const g = document.getElementById("g");
for (const cell of cells) {
  const box = document.createElement("div"); box.className = "c";
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256;
  const input = document.createElement("input"); input.placeholder = "your guess"; input.dataset.id = cell.id;
  const note = document.createElement("div");
  box.append(canvas, input);
  if (cell.asset) {
    drawAssetSquare(canvas.getContext("2d"), prepareAsset(cell.asset), palette, { background: "#ffffff" });
    const b = document.createElement("button"); b.textContent = "Check with Clef";
    b.onclick = async () => {
      b.disabled = true;
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      const res = await fetch("/clef?id=" + cell.id, { method: "POST", body: blob });
      note.textContent = (await res.json()).text;
    };
    box.append(b);
  } else { note.textContent = "no valid drawing"; input.disabled = true; }
  box.append(note); g.append(box);
}
document.getElementById("reveal").onclick = async () => {
  const guesses = Object.fromEntries([...g.querySelectorAll("input")].map((i) => [i.dataset.id, i.value.trim()]));
  const rows = await (await fetch("/reveal", { method: "POST", body: JSON.stringify(guesses) })).json();
  g.querySelectorAll("input").forEach((i) => (i.disabled = true));
  const out = document.getElementById("out");
  out.replaceChildren();
  const marks = {};
  for (const r of rows) {
    const label = document.createElement("label"); label.style.display = "block";
    const tick = document.createElement("input"); tick.type = "checkbox"; tick.style.width = "auto";
    tick.checked = !!r.guess && r.subject.toLowerCase().includes(r.guess.toLowerCase());
    tick.onchange = () => (marks[r.id] = tick.checked); marks[r.id] = tick.checked;
    label.append(tick, " " + r.subject + " | guessed: " + (r.guess || "-") + " | " + r.model + " " + r.mode);
    out.append(label);
  }
  const done = document.createElement("button"); done.textContent = "Rank (tick = recognised)";
  const table = document.createElement("pre");
  done.onclick = async () => (table.textContent = await (await fetch("/rank", { method: "POST", body: JSON.stringify(marks) })).text());
  out.append(done, table);
};
</script>`;
}

function rank(marks) {
  const rows = load(RESULTS, []).filter((r) => r.id in marks);
  const by = {};
  for (const r of rows) {
    const k = `${r.model}:${r.mode}`;
    by[k] ??= { key: k, model: r.model, n: 0, right: 0, valid: 0, seconds: 0, cost: 0 };
    const s = by[k];
    s.n++;
    s.right += marks[r.id] ? 1 : 0;
    s.valid += r.valid ? 1 : 0;
    s.seconds += r.seconds;
    s.cost += r.cost;
  }
  const order = Object.values(by).sort((a, b) => b.right - a.right || b.valid - a.valid || a.seconds - b.seconds || a.cost - b.cost);
  const best = order.filter((s, i) => order.findIndex((o) => o.model === s.model) === i);
  const lines = order.map((s) => `${s.key.padEnd(30)} recognised ${s.right}/${s.n}  valid ${s.valid}/${s.n}  ${(s.seconds / s.n).toFixed(1)}s  ${s.cost.toFixed(2)} cr`);
  const round = rows[0]?.round;
  if (round === 1) lines.push("", `Round 2: node scripts/bakeoff/run.mjs --round 2 --finalists ${best.slice(0, 2).map((s) => s.key).join(",")} --yes`);
  if (round === 2) {
    const all = load("scripts/bakeoff/marks.json", {});
    const winner = best[0];
    const total = Object.entries({ ...all, ...marks }).filter(([id, ok]) => ok && load(RESULTS, []).some((r) => r.id === id && `${r.model}:${r.mode}` === winner.key)).length;
    lines.push("", `Winner ${winner.key}: ${total}/10 recognised. Gate (7/10): ${total >= 7 ? `PASS. Set DRAW_MODEL=${winner.model}` : "FAIL. Set DRAW_MODE=library"}`);
  }
  writeFileSync("scripts/bakeoff/marks.json", JSON.stringify({ ...load("scripts/bakeoff/marks.json", {}), ...marks }));
  return lines.join("\n");
}

const read = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => ((size += c.length) > 1e6 ? req.destroy() : chunks.push(c)));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (type, body) => res.writeHead(200, { "content-type": type }).end(body);
  try {
    if (url.pathname === "/") return send("text/html; charset=utf-8", page());
    if (url.pathname.startsWith("/m/")) {
      const path = normalize(url.pathname.slice(3));
      if (path.startsWith("..") || !path.endsWith(".ts")) return res.writeHead(404).end();
      return send("text/javascript", transpile(join("src/lib", path)));
    }
    const body = await read(req);
    if (url.pathname === "/reveal") {
      const guesses = JSON.parse(body);
      writeFileSync(GUESSES, JSON.stringify(guesses));
      return send("application/json", JSON.stringify(load(RESULTS, []).filter((r) => r.id in guesses).map((r) => ({ id: r.id, subject: r.subject, model: r.model, mode: r.mode, guess: guesses[r.id] }))));
    }
    if (url.pathname === "/rank") return send("text/plain", rank(JSON.parse(body)));
    if (url.pathname === "/clef") {
      const row = load(RESULTS, []).find((r) => r.id === url.searchParams.get("id"));
      // A cast drawing is tested the way the app tests it: against its cast-mates.
      const options = row.cast?.length
        ? castOptions(row.subject, ["tree", "fish", "house", "kettle"], row.cast).options
        : shuffle([row.subject, "turkey", "tree", "toolbox", "house", "unrecognisable"].filter((v, i, a) => a.indexOf(v) === i));
      const r = await sarvam("/v2/systemone", {
        json: { model: "clef", state: "A flat storybook drawing.", images: [`data:image/png;base64,${body.toString("base64")}`], questions: { what: { type: "choice", instructions: "What does this drawing show?", criteria: Object.fromEntries(options.map((o, i) => [`o${i}`, o])) } } },
      });
      const p = r.body.answers?.what?.probabilities?.[`o${options.indexOf(row.subject)}`];
      return send("application/json", JSON.stringify({ text: r.ok ? `Clef: P(target) = ${p?.toFixed(2)} ${(row.cast?.length ? p >= 0.24 && row.cast.every((n) => (r.body.answers.what.probabilities[`o${options.indexOf(n)}`] ?? 0) <= p) : p >= 0.6) ? "pass" : "fail"}` : `Clef failed (${r.status})` }));
    }
    res.writeHead(404).end();
  } catch (e) {
    res.writeHead(500).end(String(e.message));
  }
}).listen(4477, "127.0.0.1", () => console.log("Contact sheet: http://localhost:4477"));
