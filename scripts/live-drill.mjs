// Live Safety Drill check: a real page through Document AI Extract, then the drill.
//   node scripts/live-drill.mjs <url> <page.png> [en|hi|...]      about 3 credits
import { readFileSync } from "node:fs";
const [BASE = "http://127.0.0.1:3000", PAGE, LANG] = process.argv.slice(2);
const ip = `10.8.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
async function post(path, body) {
  const form = body instanceof FormData;
  const started = Date.now();
  const res = await fetch(`${BASE}/api/${path}`, { method: "POST", headers: { "x-forwarded-for": ip, ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})), s: ((Date.now() - started) / 1000).toFixed(1) };
}
const form = new FormData();
form.set("file", new Blob([readFileSync(PAGE)], { type: "image/png" }), "page.png");
if (LANG) form.set("language", LANG);
const ex = await post("extract", form);
const x = ex.body.extraction;
console.log("extract", ex.status, `${ex.s}s`);
if (!x?.rules.length) {
  console.log(JSON.stringify(ex.body));
  process.exit(1);
}
for (const r of x.rules) console.log(" ", r.id, r.box.map((n) => n.toFixed(2)).join(","), r.text);
for (const b of x.page.blocks.filter((b) => b.style !== "rule")) console.log("  block", b.style, b.text);
const spine = await post("spine", { storyId: x.id, language: null, ruleIds: x.rules.map((r) => r.id) });
const story = spine.body.story;
console.log("spine", spine.status, `${spine.s}s`, story ? `${story.language} | ${story.entities.map((e) => e.name).join(", ")}` : JSON.stringify(spine.body));
if (!story) process.exit(1);
console.log("question:", story.question.text, "|", story.question.safeLabel, "|", story.question.unsafeLabel);
const show = async (part, extra = {}) => {
  const r = await post("scenes", { storyId: x.id, language: story.language, part, ...extra });
  const s = r.body.scenes?.[0];
  console.log(part, r.status, `${r.s}s`, s ? `[${s.sourcePath ?? "-"}${s.noConsequence ? " no-consequence" : ""}] ${s.lines.map((l) => l.text).join(" / ")}` : JSON.stringify(r.body));
};
for (const part of ["scene-1", "scene-2", "scene-3", "question"]) await show(part);
await post("answer", (() => { const f = new FormData(); f.set("storyId", x.id); f.set("choice", "unsafe"); return f; })());
for (const part of ["ending-1", "ending-2"]) await show(part, { verdict: "unsafe" });
