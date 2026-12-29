// Painted backdrops and true-to-life casts. Free: unit checks, then a production
// server against scripts/mock-sarvam.mjs. Run `npm run build` first.
//   node scripts/verify-visuals.mjs
// Uses its own database (rm_visuals). Says nothing about how good live drawings look.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { importTs } from "./lib.mjs";
import { CAST, JUNGLE, painting, RULES, startMock } from "./mock-sarvam.mjs";

let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && extra ? ` -> ${extra}` : ""}`);
};

const species = await importTs("src/lib/story/species.ts");
const { BACKUP_CAST } = await importTs("src/lib/story/animals.ts");
const { toAsset } = await importTs("src/lib/story/drawing.ts");
const { toPainting } = await importTs("src/lib/story/painting.ts");
const { samePlace, placeKey, MAX_PAINTINGS } = await importTs("src/lib/story/setting.ts");
const clef = await importTs("src/server/clef.ts");

console.log("# Species guide");
const colour = (name, idea = "", extra = {}) => species.subjectColors({ nameEn: name, ...extra }, idea)?.primary;
const distinct = ["lion", "monkey", "elephant", "mango"].map((n) => colour(n));
check("lion, monkey, elephant and mango each have their own colour", new Set(distinct).size === 4, distinct.join(" "));
const h = (n) => species.speciesHeight({ nameEn: n });
check("elephant > lion > monkey > mango on stage", h("elephant") > h("lion") && h("lion") > h("monkey") && h("monkey") > h("mango"), [h("elephant"), h("lion"), h("monkey"), h("mango")].join(" "));
check("a cub is smaller than a lion", h("lion cub") < h("lion"));
check("asked-for shades are kept", species.unusualColor({ nameEn: "deer" }, "a golden deer") === "golden" && species.unusualColor({ nameEn: "mango" }, "a green mango") === "green" && !species.findSpecies("oil drum"));
check("head noun matching", species.findSpecies("golden crow")?.name === "crow" && !species.findSpecies("dog house") && !species.findSpecies("sea lion"));
check("blue elephant keeps the request", species.unusualColor({ nameEn: "elephant" }, "a blue elephant in a village") === "blue" && colour("elephant", "a blue elephant") === "#3F7FD6");
check("golden crow keeps the request", species.unusualColor({ nameEn: "crow" }, "The golden crow flies") === "golden");
check("a planner colour (idea in another language) is honoured", colour("elephant", "एक नीला हाथी", { color: "blue" }) === "#3F7FD6");
check("natural words change nothing", !species.unusualColor({ nameEn: "lion" }, "a golden lion") && !species.unusualColor({ nameEn: "elephant" }, "a big grey elephant"));
check("a colour on someone else is not borrowed", !species.unusualColor({ nameEn: "monkey" }, "a blue elephant and a monkey"));
const brief = species.drawingBrief({ nameEn: "monkey" }, [{ nameEn: "lion" }, { nameEn: "mango" }]);
check("the drawing request names the cast to differ from", brief.includes("lion:") && brief.includes("mango:") && brief.includes("differ unmistakably"), brief);

console.log("\n# Backup cast");
const shapes = [];
for (const name of CAST) {
  let asset;
  try {
    asset = toAsset(BACKUP_CAST[name], name, name);
  } catch (e) {
    check(`${name} passes the drawing validator`, false, e.message);
    continue;
  }
  check(`${name} passes the drawing validator, with a face`, Boolean(asset.face) && asset.w === 100);
  shapes.push(JSON.stringify(asset.parts.map((p) => p.shapes)));
}
check("all seven silhouettes differ", new Set(shapes).size === 7);

console.log("\n# Painting validation");
const good = toPainting(painting(), "loc-a");
check("a malformed element is dropped on its own", good.mid.length === painting().mid.length - 1);
const rejects = (raw) => {
  try {
    toPainting(raw, "x");
    return false;
  } catch {
    return true;
  }
};
check("sparse, colourless, one-corner and non-JSON paintings are rejected", rejects({ ...painting(), mid: painting().mid.slice(0, 1) }) && rejects({ ...painting(), sky: "blue" }) && rejects(null) && rejects({ ...painting(), mid: Array(6).fill(painting().mid[0]) }));
const slab = toPainting({ ...painting(), mid: [{ type: "rect", x: 0, y: 0, w: 360, h: 640, fill: "#000000" }, ...painting().mid] }, "x");
check("a shape covering the whole picture is dropped", slab.mid.length === good.mid.length);
check("same place in other words is one place", placeKey("A jungle with tall trees") === placeKey("tall trees, the jungle") && samePlace("a sandy beach with palm trees", "sandy beach with a palm tree"));
check("night and day are different pictures", !samePlace("a sandy beach with palm trees", "a sandy beach with palm trees at night"));
check("cap is small", MAX_PAINTINGS === 4);

console.log("\n# Cast-aware blind test");
const { options, cast } = clef.castOptions("lion", ["tree", "fish", "house", "kettle"], ["monkey", "elephant", "tiger", "dog"]);
check("six options with up to three cast-mates", options.length === 6 && new Set(options).size === 6 && cast.length === 3, options.join(","));
const answer = (p) => ({ choice: `o${options.indexOf(Object.entries(p).sort((a, b) => b[1] - a[1])[0][0])}`, probabilities: Object.fromEntries(Object.entries(p).map(([k, v]) => [`o${options.indexOf(k)}`, v])) });
const beaten = clef.clefResult(answer({ lion: 0.35, [cast[0]]: 0.45 }), options, "lion", 0.3, cast);
check("a cast-mate scoring higher fails, and is named", !beaten.ok && beaten.top === cast[0]);
check("the bar is lower with a cast on offer", clef.clefResult(answer({ lion: 0.26, [cast[0]]: 0.2 }), options, "lion", 0.3, cast).ok && !clef.clefResult(answer({ lion: 0.26 }), options, "lion", 0.3).ok);

/* ---------- through the server ---------- */

const PG = process.env.VERIFY_PG || "postgresql://postgres:postgres@127.0.0.1:5432";
const psql = (db, q) => execFileSync("psql", [`${PG}/${db}`, "-tAc", q], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
psql("postgres", "drop database if exists rm_visuals with (force)");
psql("postgres", "create database rm_visuals");
const mock = await startMock(4488);
const apps = [];
function serve(port, env) {
  const app = spawn("node_modules/.bin/next", ["start", "-p", String(port)], {
    env: { ...process.env, SARVAM_BASE_URL: "http://127.0.0.1:4488", SARVAM_API_KEY: "mock-key-0000000", DATABASE_URL: `${PG}/rm_visuals`, DAILY_CREDIT_CAP: "200", BACKDROP_MODE: "", DRAW_MODE: "", ...env },
    stdio: "ignore",
    detached: true,
  });
  apps.push(app);
  return `http://127.0.0.1:${port}`;
}
let BASE = serve(3171, {});
let ip = 0;
const up = async () => {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
};
async function post(path, body) {
  const form = body instanceof FormData;
  const r = await fetch(`${BASE}/api/${path}`, { method: "POST", headers: { "x-forwarded-for": `10.8.0.${ip}`, ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const formOf = (o) => Object.entries(o).reduce((f, [k, v]) => (Array.isArray(v) ? f.set(k, v[0], v[1]) : f.set(k, v), f), new FormData());
async function start(idea) {
  ip++;
  const storyId = (await post("brief", formOf({ mode: "open", text: idea }))).body.storyId;
  const spine = await post("spine", { storyId, language: "en" });
  const scene = async (part, extra = {}) => (await post("scenes", { storyId, language: "en", part, ...extra })).body.scenes?.[0];
  return { storyId, spine, scene };
}
const chats = (name) => mock.log.filter((e) => e.json?.response_format?.json_schema?.name === name);
const spineCalls = () => mock.log.filter((e) => e.json?.messages?.[0]?.content.includes("plan the whole story"));

try {
  await up();
  console.log("\n# Painted backdrops");
  const a = await start("a peacock and a crow fix a cart");
  const s1 = await a.scene("scene-1");
  check("a creative scene carries its setting", s1.setting?.text === JUNGLE && s1.setting.key === placeKey(JUNGLE), JSON.stringify(s1.setting));
  check("the writer is asked for settings", spineCalls().at(-1).json.messages[0].content.includes('has "setting"'));
  const paint = (storyId, setting) => post("backdrop", { storyId, setting });
  const first = await paint(a.storyId, s1.setting.key);
  check("the setting is painted", first.status === 200 && first.body.painting.mid.length === 5, JSON.stringify(first).slice(0, 200));
  await paint(a.storyId, s1.setting.key);
  const s2 = await a.scene("scene-2");
  check("consecutive scenes in one place share one key and one painting", s2.setting.key === s1.setting.key && chats("backdrop").length === 1);
  const b = await start("a peacock and a crow fix a cart");
  await paint(b.storyId, (await b.scene("scene-1")).setting.key);
  check("the same place in another story comes from the cache", chats("backdrop").length === 1);
  check("an unknown setting is refused", (await paint(a.storyId, "loc-zzzz")).status === 422);
  const usage = () => Number(psql("rm_visuals", "select coalesce(sum(credits),0) from rm_usage where scope='global'"));

  mock.state.manyPlaces = true;
  psql("rm_visuals", "delete from rm_cache");
  const c = await start("a monkey travels far and wide");
  const scenes = [await c.scene("scene-1"), await c.scene("scene-2"), await c.scene("scene-3")];
  await post("answer", formOf({ storyId: c.storyId, choice: "safe" }));
  scenes.push(await c.scene("ending-1", { verdict: "safe" }), await c.scene("ending-2", { verdict: "safe" }));
  const keys = [...new Set(scenes.map((s) => s.setting.key))];
  check("five distinct places in one story", keys.length === 5, scenes.map((s) => s.setting.text).join(" | "));
  const before = chats("backdrop").length;
  const credits = usage();
  const painted = [];
  for (const k of keys) painted.push((await paint(c.storyId, k)).status);
  check("broken and sparse paintings are rejected", painted[3] === 422 && painted[4] === 422, painted.join(" "));
  check("no more than the cap reaches the model", chats("backdrop").length - before === MAX_PAINTINGS, String(chats("backdrop").length - before));
  check("painting is counted against the daily credits", Math.abs(usage() - credits - 0.3 * MAX_PAINTINGS) < 0.001, String(usage() - credits));
  check("a rejected painting is not retried", (await paint(c.storyId, keys[3])).status === 422 && chats("backdrop").length - before === MAX_PAINTINGS);
  mock.state.manyPlaces = false;

  console.log("\n# Cast: colours, sizes, visual check, fallbacks");
  const d = await start("MOCK-CAST a blue elephant, a lion and a monkey in a jungle");
  check("cast story planned", d.spine.status === 200, JSON.stringify(d.spine).slice(0, 200));
  const draw = (storyId, assetId, repair = false) => post("asset", { storyId, assetId, repair });
  const lion = (await draw(d.storyId, "lion")).body.asset;
  const sent = chats("drawing").at(-1).json;
  check("lion request names the others", /Also in this story: .*monkey.*elephant/s.test(sent.messages[1].content), sent.messages[1].content);
  check("contrasting examples replace the sitting cat", ["a lion", "a monkey", "a crow"].every((x) => sent.messages[0].content.includes(`Request: ${x}`)) && !sent.messages[0].content.includes("sitting cat"));
  check("the model is asked for this subject's colours", sent.response_format.json_schema.schema.required.includes("colors"));
  const monkey = (await draw(d.storyId, "monkey")).body.asset;
  const elephant = (await draw(d.storyId, "elephant")).body.asset;
  const mango = (await draw(d.storyId, "mango")).body.asset;
  check("four subjects, four colours", new Set([lion, monkey, elephant, mango].map((x) => x?.colors?.primary)).size === 4);
  check("the blue elephant stays blue", elephant.colors.primary === "#3F7FD6");
  const e1 = await d.scene("scene-1");
  const scale = Object.fromEntries(e1.place.map((p) => [p.ref, p.scale]));
  check("stage sizes: elephant > lion > monkey > mango", scale.elephant > scale.lion && scale.lion > scale.monkey && scale.monkey > scale.mango, JSON.stringify(scale));

  const png = [new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), "hero.png"];
  mock.state.clefTarget = "monkey";
  const confused = await post("clef-check", formOf({ storyId: d.storyId, assetId: "lion", image: png }));
  const offered = Object.values(mock.log.filter((e) => e.json?.model === "clef").at(-1).json.questions.what.criteria);
  check("the blind test offers cast-mates", offered.includes("monkey") && offered.length === 6, offered.join(","));
  check("a lion read as the monkey fails", confused.body.ok === false, JSON.stringify(confused.body));
  await draw(d.storyId, "lion", true);
  check("the repair is told what it was mistaken for", chats("drawing").at(-1).json.messages[1].content.includes('mistaken for "monkey"'));
  mock.state.clefTarget = undefined;

  mock.state.brokenDrawings = true;
  psql("rm_visuals", "delete from rm_cache");
  const f = await start("MOCK-CAST a golden crow leads the animals");
  const backups = {};
  for (const name of CAST) {
    const one = await draw(f.storyId, name);
    const two = await draw(f.storyId, name, true);
    if (one.status === 422 && two.status === 200 && two.body.asset.reviewed) backups[name] = two.body.asset;
  }
  check("two failed drawings bring the hand-drawn animal, for all seven", Object.keys(backups).length === 7, Object.keys(backups).join(","));
  check("the backup keeps a requested colour", backups.crow?.colors.primary === "#EDB62B");
  check("an object with no backup stays a labelled shape", (await draw(f.storyId, "mango")).status === 422 && (await draw(f.storyId, "mango", true)).status === 422);
  mock.state.brokenDrawings = false;

  console.log("\n# Safety drills, people and samples are unchanged");
  ip++;
  const page = [new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 100, 0, 0, 0, 140])], { type: "image/png" }), "page.png"];
  const x = (await post("extract", formOf({ file: page, language: "en" }))).body.extraction;
  await post("spine", { storyId: x.id, language: null, ruleIds: x.rules.map((r) => r.id) });
  check("drill writer is not asked for settings", !spineCalls().at(-1).json.messages[0].content.includes('has "setting"'));
  const drillSystem = spineCalls().at(-1).json.messages[0].content;
  check("drill schema carries no new fields", !drillSystem.includes('"setting"') && !drillSystem.includes('"color"'));
  const d1 = (await post("scenes", { storyId: x.id, language: "en", part: "scene-1" })).body.scenes[0];
  check("drill scene has a preset backdrop only", Boolean(d1.backdrop) && !d1.setting && !d1.painting && RULES.length > 0);
  check("drill backdrop painting is refused", (await paint(x.id, placeKey(JUNGLE))).status === 422);
  const drum = (await draw(x.id, "drum")).body.asset;
  const drillDraw = chats("drawing").at(-1).json;
  const original = JSON.parse(readFileSync("src/server/drawing-prompt.json", "utf8"));
  check("drill drawings use the original prompt and palette", drillDraw.messages[0].content === original.rules + original.examples && !drum.colors);
  const worker = (await draw(x.id, "worker")).body.asset;
  check("people still come from the rig", worker.reviewed && !worker.colors);
  const sample = await post("scenes?fixture=peacock", { storyId: "peacock", language: "en", part: "scene-1" });
  check("samples have no settings or paintings", sample.status === 200 && sample.body.scenes.every((s) => !s.setting && !s.painting), JSON.stringify(sample).slice(0, 200));

  const health = await (await fetch(`${BASE}/api/health`)).json();
  check("health reports the backdrop mode", health.ok && health.backdrops === "painted" && Array.isArray(health.notes));

  console.log("\n# BACKDROP_MODE=preset and DRAW_MODE=library");
  BASE = serve(3172, { BACKDROP_MODE: "preset", DRAW_MODE: "library" });
  await up();
  const calls = chats("backdrop").length;
  const g = await start("MOCK-CAST animals in the park");
  const g1 = await g.scene("scene-1");
  check("toggle off: no settings asked for or sent", !g1.setting && !spineCalls().at(-1).json.messages[0].content.includes('has "setting"'));
  check("toggle off: painting refused, no model call", (await paint(g.storyId, placeKey(JUNGLE))).status === 422 && chats("backdrop").length === calls);
  const drawnBefore = chats("drawing").length;
  const libraryLion = await draw(g.storyId, "lion");
  check("library mode uses the backup lion without a model call", libraryLion.body.asset?.reviewed && chats("drawing").length === drawnBefore, JSON.stringify(libraryLion).slice(0, 200));
} catch (e) {
  check("run", false, e.stack);
} finally {
  for (const app of apps) process.kill(-app.pid);
  mock.close();
}
console.log(failed ? `\n${failed} checks failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
