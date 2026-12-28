// Listener twists (/api/twist): spoken, typed and drawn, in short, long and drill
// stories. Production server + real Postgres + stand-in Sarvam, so it is free.
// Run `npm run build` first.   node scripts/verify-twist.mjs
import { execFileSync, spawn } from "node:child_process";
import { startMock } from "./mock-sarvam.mjs";

const PG = process.env.VERIFY_PG || "postgresql://postgres:postgres@127.0.0.1:5432";
const psql = (db, q) => execFileSync("psql", [`${PG}/${db}`, "-tAc", q], { stdio: ["ignore", "pipe", "pipe"] });
psql("postgres", "drop database if exists rm_twist with (force)");
psql("postgres", "create database rm_twist");

const mock = await startMock(4496);
const app = spawn("node_modules/.bin/next", ["start", "-p", "3141"], {
  env: { ...process.env, SARVAM_BASE_URL: "http://127.0.0.1:4496", SARVAM_API_KEY: "mock-key-0000000", DATABASE_URL: `${PG}/rm_twist`, DAILY_CREDIT_CAP: "500" },
  stdio: "ignore",
  detached: true,
});
const BASE = "http://127.0.0.1:3141";
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && extra ? ` -> ${extra}` : ""}`);
};
let visitor = 0;
async function post(path, body) {
  const form = body instanceof FormData;
  const r = await fetch(`${BASE}/api/${path}`, { method: "POST", headers: { "x-forwarded-for": `10.2.0.${visitor}`, ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const formOf = (o) => Object.entries(o).reduce((f, [k, v]) => (Array.isArray(v) ? f.set(k, v[0], v[1]) : f.set(k, v), f), new FormData());

async function start(extra = {}) {
  visitor++;
  const brief = await post("brief", formOf({ mode: "open", text: "a peacock and a crow fix a cart", ...extra }));
  const storyId = brief.body.storyId;
  await post("spine", { storyId, language: "en" });
  await post("scenes", { storyId, language: "en", part: "scene-1" });
  return storyId;
}

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(BASE).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }

  console.log("\n# Short story");
  let storyId = await start();
  const write = (o) => post("twist", formOf({ action: "write", storyId, language: "en", road: "", ...o }));
  const heard = await post("twist", formOf({ action: "hear", storyId, language: "en", road: "", audio: [new Blob(["an elephant arrives"], { type: "audio/webm" }), "twist.webm"] }));
  check("speech is written down for confirmation", heard.body.text === "an elephant arrives", JSON.stringify(heard));
  const noise = await post("twist", formOf({ action: "hear", storyId, language: "en", road: "", audio: [new Blob([".."], { type: "audio/webm" }), "twist.webm"] }));
  check("noise is not a twist", noise.body.text === "", JSON.stringify(noise));
  check("an empty twist is refused", (await write({ text: "a" })).status === 422);
  const short = await write({ text: "a friendly elephant offers a ride" });
  check("typed twist writes the ending", short.body.status === "ok" && short.body.last && short.body.scenes.length === 2, JSON.stringify(short).slice(0, 300));
  check("twist is its own branch", short.body.step === "a" && short.body.scenes?.[0].id === "pa-safe1", short.body.scenes?.[0].id);
  check("newcomer joins the cast", short.body.story?.entities.some((e) => e.id === "elephant"));
  const preset = await post("scenes", { storyId, language: "en", part: "ending-1", verdict: "unsafe" });
  check("the road not taken can still be fetched", preset.status === 200, JSON.stringify(preset).slice(0, 200));
  const moved = await post("translate", { storyId, language: "hi", sceneIds: ["s1", "s2", "s3", "q", "pa-safe1", "pa-safe2"] });
  check("language switch covers the twist scenes", moved.status === 200 && moved.body.scenes.length === 6 && moved.body.story.entities.some((e) => e.id === "elephant"), JSON.stringify(moved).slice(0, 300));
  const drawn = await write({ drawing: "umbrella" });
  const first = drawn.body.scenes?.[0];
  check("a drawing is staged and named", Boolean(first?.place.some((p) => p.ref.startsWith("doodle-")) && first.lines[0].text.includes("umbrella")), JSON.stringify(first).slice(0, 300));

  console.log("\n# Longer story");
  storyId = await start({ length: "medium" });
  const next = await write({ text: "they build a boat together" });
  check("twist writes the next chapter", next.body.status === "ok" && !next.body.last && next.body.scenes.length === 4, JSON.stringify(next).slice(0, 300));
  const after = await post("chapter", { storyId, language: "ta", trail: [next.body.step, "safe"] });
  check("a preset choice continues the twisted road", after.status === 200 && after.body.scenes.length === 4, JSON.stringify(after).slice(0, 200));
  const end = await post("twist", formOf({ action: "write", storyId, language: "en", road: `${next.body.step}s`, text: "MOCK-UNSAFE everyone races off" }));
  check("a last-fork twist finishes the story", end.body.last === true && end.body.verdict === "unsafe", JSON.stringify(end).slice(0, 300));

  console.log("\n# Safety drill");
  visitor++;
  const extraction = await post("extract", formOf({ sample: "true" }));
  storyId = extraction.body.extraction?.id;
  await post("spine", { storyId, language: null, ruleIds: extraction.body.extraction.rules.map((r) => r.id) });
  await post("scenes", { storyId, language: "en", part: "scene-1" });
  const risky = await write({ text: "MOCK-UNSAFE I step over the tape" });
  check("a risky action is judged honestly", risky.body.rating === "risky" && risky.body.verdict === "unsafe", JSON.stringify(risky).slice(0, 300));
  check("the action is quoted back", risky.body.scenes?.[0].lines[0].text.includes("I step over the tape"));
  check("the consequence cites a rule", Boolean(risky.body.scenes?.[0].sourcePath));
  const partly = await write({ text: "MOCK-PARTLY I only warn people" });
  check("a partial action needs caution", partly.body.rating === "caution" && partly.body.verdict === "unsafe", JSON.stringify(partly).slice(0, 200));
  const sketch = await write({ drawing: "sword" });
  check("drills never take drawings into the scene", !sketch.body.scenes?.[0].place.some((p) => p.ref.startsWith("doodle-")));
} catch (e) {
  failed++;
  console.error(e);
} finally {
  try {
    process.kill(-app.pid);
  } catch {
    // already gone
  }
  mock.close?.();
}
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
