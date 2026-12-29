// Phase 2 and 3 plumbing check, free: a production server and a real Postgres,
// with Sarvam replaced by scripts/mock-sarvam.mjs. Run `npm run build` first.
//   node scripts/verify-pipeline.mjs
// Uses its own database (rm_verify), so nothing from the stand-in reaches the app's cache.
import { execFileSync, spawn } from "node:child_process";
import { RULES, startMock } from "./mock-sarvam.mjs";

const PG = process.env.VERIFY_PG || "postgresql://postgres:postgres@127.0.0.1:5432";
const psql = (db, q) => execFileSync("psql", [`${PG}/${db}`, "-tAc", q], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
psql("postgres", "drop database if exists rm_verify with (force)");
psql("postgres", "create database rm_verify");

const mock = await startMock(4499);
const app = spawn("node_modules/.bin/next", ["start", "-p", "3111"], {
  env: { ...process.env, SARVAM_BASE_URL: "http://127.0.0.1:4499", SARVAM_API_KEY: "mock-key-0000000", DATABASE_URL: `${PG}/rm_verify` },
  stdio: "ignore",
  detached: true,
});
const BASE = "http://127.0.0.1:3111";
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && extra ? ` -> ${extra}` : ""}`);
};
const sent = (path) => mock.log.filter((e) => e.path === path);
let ip = "10.1.1.1";
async function post(path, body) {
  const form = body instanceof FormData;
  const r = await fetch(`${BASE}/api/${path}`, { method: "POST", headers: { "x-forwarded-for": ip, ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const formOf = (o) => Object.entries(o).reduce((f, [k, v]) => (Array.isArray(v) ? f.set(k, v[0], v[1]) : f.set(k, v), f), new FormData());
const clip = (words) => [new Blob([words], { type: "audio/webm;codecs=opus" }), "answer.webm"];
const lines = (scene) => scene.lines.map((l) => l.text);

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(BASE).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }

  console.log("\n# Open story");
  const brief = await post("brief", formOf({ mode: "open", text: "a peacock and a crow fix a cart" }));
  check("brief", brief.status === 200 && brief.body.status === "ok", JSON.stringify(brief));
  const id = brief.body.storyId;
  const spine = await post("spine", { storyId: id, language: "en" });
  check("spine", spine.status === 200, JSON.stringify(spine));

  const asset = await post("asset", { storyId: id, assetId: "peacock" });
  check("hero drawing", asset.status === 200 && asset.body.asset.parts[0].id !== undefined, JSON.stringify(asset).slice(0, 200));
  const png = [new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), "hero.png"];
  mock.state.clefTarget = "peacock";
  const peacock = await post("clef-check", formOf({ storyId: id, assetId: "peacock", image: png }));
  mock.state.clefTarget = "crow";
  const crow = await post("clef-check", formOf({ storyId: id, assetId: "crow", image: png }));
  check("Clef: unreadable hero fails, readable hero passes", peacock.body.ok === false && crow.body.ok === true, JSON.stringify([peacock.body, crow.body]));
  const clefSent = sent("/v2/systemone").filter((e) => e.json.model === "clef");
  const options = Object.values(clefSent[0].json.questions.what.criteria);
  check("Clef options: target, 4 look-alikes, unrecognisable, no repeats", options.length === 6 && new Set(options).size === 6 && options.includes("unrecognisable"), options.join(","));
  check("Clef gets the PNG as a base64 data URI", clefSent[0].json.images[0].startsWith("data:image/png;base64,"));
  const before = clefSent.length;
  await post("clef-check", formOf({ storyId: id, assetId: "cart", image: png }));
  check("minor props skip Clef", sent("/v2/systemone").filter((e) => e.json.model === "clef").length === before);

  const cached = () => psql("rm_verify", "select value->'parts'->0->>'name' from rm_cache where kind='drawing' order by 1");
  const repair = await post("asset", { storyId: id, assetId: "peacock", repair: true });
  const repairPrompt = sent("/v2/chat/completions").at(-1).json.messages[1].content;
  check("repair sends the old JSON and Clef's top answer", repair.status === 200 && repairPrompt.includes('mistaken for "tree"') && repairPrompt.includes("Previous JSON"), repairPrompt.slice(0, 200));
  check("a PNG-prompted repair never enters the shared cache", !cached().includes("repaired"), cached());
  check("nothing is auto-approved", psql("rm_verify", "select count(*) from rm_cache where approved") === "0");
  check("only one repair per drawing", (await post("asset", { storyId: id, assetId: "peacock", repair: true })).status === 422);

  const get = async (part, extra = {}) => (await post("scenes", { storyId: id, language: "en", part, ...extra })).body.scenes?.[0];
  const s1 = await get("scene-1");
  await get("scene-2");
  await get("scene-3");
  const q = await get("question");
  check("scenes 1-3 and the question", Boolean(s1 && q && q.id === "q"));
  check("endings are withheld before an answer", (await post("scenes", { storyId: id, language: "en", part: "ending-1", verdict: "safe" })).status === 422);

  console.log("\n# Spoken answer");
  const answer = (words) => post("answer", formOf({ storyId: id, audio: clip(words) }));
  const veto = await answer("MOCK-VETO call someone then touch it");
  check("a safe verdict that may break the rule is withdrawn", veto.body.verdict === "unclear", JSON.stringify(veto.body));
  check("below 0.80 is unclear", (await answer("MOCK-LOW maybe call")).body.verdict === "unclear");
  check("off topic is unclear", (await answer("MOCK-OFF the sky")).body.verdict === "unclear");
  check("unsafe branches unsafe", (await answer("MOCK-UNSAFE touch it")).body.verdict === "unsafe");
  check("safe branches safe", (await answer("I will call an adult")).body.verdict === "safe");
  const stt = sent("/speech-to-text")[0].form;
  check("saaras:v4 in translate mode", stt.model === "saaras:v4" && stt.mode === "translate", JSON.stringify(stt));
  check("codec suffix stripped", stt.type === "audio/webm", stt.type);
  const terms = JSON.parse(stt.keyterms[0] ?? "[]");
  check("keyterms: one JSON field, deduplicated, within limits", stt.keyterms.length === 1 && terms.length === 3 && terms.every((t) => t.length <= 64), stt.keyterms.join("|"));
  const tapped = await post("answer", formOf({ storyId: id, choice: "safe" }));
  check("button choice is taken directly", tapped.body.verdict === "safe" && tapped.body.heardEnglish === null);
  check("ending after the answer", Boolean(await get("ending-1", { verdict: "safe" })));

  console.log("\n# Language switch");
  const ids = ["s1", "s2", "s3", "q"];
  const ta = await post("translate", { storyId: id, language: "ta", sceneIds: ids });
  check("translate: story, names, labels and scenes", ta.status === 200 && ta.body.story.question.safeLabel.startsWith("[ta-IN]") && ta.body.story.entities[0].nameLocal.startsWith("[ta-IN]") && ta.body.scenes.length === 4, JSON.stringify(ta).slice(0, 300));
  check("IDs and placements are preserved", ta.body.scenes[0].id === "s1" && JSON.stringify(ta.body.scenes[0].place) === JSON.stringify(s1.place));
  check("a drifted translation is redone with the second model", lines(ta.body.scenes[0])[0].startsWith("[ta-IN]") && sent("/translate").some((e) => e.json.model === "mayura:v1"), lines(ta.body.scenes[0])[0]);
  const calls = sent("/translate").length;
  const back = await post("translate", { storyId: id, language: "en", sceneIds: ids });
  await post("translate", { storyId: id, language: "ta", sceneIds: ids });
  check("switching back and forth costs no new translate calls", sent("/translate").length === calls && back.body.story.question.safeLabel === "Call an adult");
  const tts = () => post("tts", { storyId: id, language: "or", lineId: "s1a", text: "hello", speaker: "crow" });
  await tts();
  await tts();
  check("voice: Odia is sent as od-IN, and cached", sent("/text-to-speech").length === 1 && sent("/text-to-speech")[0].json.language_code === "od-IN");

  console.log("\n# Safety drill");
  ip = "10.1.1.2";
  const page = [new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 100, 0, 0, 0, 140])], { type: "image/png" }), "page.png"];
  const ex = await post("extract", formOf({ file: page, language: "en" }));
  const x = ex.body.extraction;
  check("extract: basic mode with the language hint", sent("/doc-ai/v1/job/extract")[0].form.mode === "basic" && sent("/doc-ai/v1/job/extract")[0].form.language === "en-IN");
  check("every rule keeps its page and box (region fallback too)", x?.rules.length === 2 && x.rules.every((r) => r.page === 1 && r.box[2] < 1), JSON.stringify(x?.rules.map((r) => r.box)));
  check("the consequence block keeps its box", x?.page.blocks.some((b) => b.style === "body" && b.text === RULES[0].consequence));
  const drill = await post("spine", { storyId: x.id, language: null, ruleIds: x.rules.map((r) => r.id) });
  check("drill spine", drill.status === 200, JSON.stringify(drill));
  const d = async (part, extra = {}) => (await post("scenes", { storyId: x.id, language: "en", part, ...extra })).body.scenes[0];
  const d1 = await d("scene-1");
  const d2 = await d("scene-2");
  await d("scene-3");
  const drillChats = sent("/v2/chat/completions").filter((e) => e.json.messages[1].content.includes("Rules from the page") && e.json.messages[0].content.includes("TASK: write"));
  check("scenes 2-3 and endings are written from the verbatim rules", drillChats.length === 2 && drillChats.every((e) => e.json.messages[1].content.includes(RULES[1].text)));
  check("each scene links to its own rule", d1.sourcePath === "rule-1" && d2.sourcePath === "rule-2", `${d1.sourcePath} ${d2.sourcePath}`);
  check("an invented hazard is replaced by the rule itself", !lines(d2).join(" ").includes("INVENTED"), lines(d2).join(" "));
  check("narration is the rules themselves: each read once, word for word, in order", lines(d1).join(" ") === RULES[0].text && lines(d2).join(" ") === RULES[1].text && d2.lines.every((l) => l.sourcePath === "rule-2"), `${lines(d1)} | ${lines(d2)}`);
  await post("answer", formOf({ storyId: x.id, audio: clip("MOCK-UNSAFE step over") }));
  const judged = sent("/v2/systemone").filter((e) => e.json.questions.branch).at(-1).json.state;
  check("the drill answer is judged against the page's words", judged.ruleEn.includes(RULES[1].text), judged.ruleEn);
  const u1 = await d("ending-1", { verdict: "unsafe" });
  const u2 = await d("ending-2", { verdict: "unsafe" });
  const said = [...lines(u1), ...lines(u2)].join(" ");
  check("no consequence stated: 'Stop, check the rule.' and the whole rule, nothing invented", lines(u1)[0] === "Stop, check the rule." && said === `Stop, check the rule. Remember: ${RULES[1].text} Read it once more on the page, then try again.` && u1.noConsequence, said);

  console.log("\n# Longer stories: a choice writes the next chapter");
  ip = "10.1.1.9";
  const big = await post("brief", formOf({ mode: "open", text: "a long peacock tale", aspect: "16:9", length: "medium" }));
  check("medium story has 3 chapters", big.body.chapters === 3, JSON.stringify(big.body));
  const bid = big.body.storyId;
  await post("spine", { storyId: bid, language: "en" });
  check("the writer is told the canvas shape", sent("/v2/chat/completions").some((e) => e.json.messages[0].content.includes("wide 16:9 landscape") && e.json.messages[0].content.includes("chapter 1 of 3")));
  for (const part of ["scene-1", "scene-2", "question"]) await post("scenes", { storyId: bid, language: "en", part });
  await post("answer", formOf({ storyId: bid, choice: "safe", chapter: "" }));
  const two = await post("chapter", { storyId: bid, language: "en", trail: ["safe"] });
  check("chapter 2: three scenes and a new question", two.status === 200 && two.body.scenes.length === 4 && two.body.story.question.text === "Chapter 2: which way?" && two.body.scenes[0].id === "ps-s1", JSON.stringify(two).slice(0, 300));
  check("the cast grows", two.body.story.entities.length === 4, JSON.stringify(two.body.story?.entities?.map((e) => e.id)));
  const other = await post("chapter", { storyId: bid, language: "en", trail: ["unsafe"] });
  check("the other choice leads somewhere else", other.body.scenes[0].id === "pu-s1" && other.body.story.entities.at(-1).id === "fox2d", JSON.stringify(other.body).slice(0, 200));
  const fox = await post("asset", { storyId: bid, assetId: "fox2c" });
  check("a newcomer can be drawn", fox.status === 200, JSON.stringify(fox).slice(0, 200));
  const heardNow = await post("answer", formOf({ storyId: bid, audio: clip("call someone"), chapter: "s" }));
  check("a spoken answer is judged against that chapter's question", heardNow.body.verdict === "safe" && sent("/speech-to-text").at(-1).form.keyterms[0].toLowerCase().includes("fox2c"), JSON.stringify(heardNow.body));
  const three = await post("chapter", { storyId: bid, language: "en", trail: ["safe", "safe"] });
  check("chapter 3 follows the path", three.body.scenes?.[0].id === "pss-s1" && three.body.story.entities.length === 5, JSON.stringify(three).slice(0, 200));
  const fin = await post("chapter", { storyId: bid, language: "en", trail: ["safe", "safe", "unsafe"] });
  check("the last choice brings two ending scenes", fin.status === 200 && fin.body.scenes.map((x) => x.id).join() === "pss-unsafe1,pss-unsafe2", JSON.stringify(fin).slice(0, 300));
  const all = [...two.body.scenes, ...three.body.scenes, ...fin.body.scenes].map((x) => x.id);
  const tr = await post("translate", { storyId: bid, language: "hi", sceneIds: ["s1", ...all], chapter: "ss", chapters: ["", "s", "ss"] });
  check("translation covers every chapter", tr.status === 200 && tr.body.scenes.length === all.length + 1 && tr.body.chapters.length === 3 && tr.body.story.question.reaskId === "pss-re", JSON.stringify(tr).slice(0, 300));
  const voice = await post("tts", { storyId: bid, language: "hi", lineId: "ps-s1a", text: "x", speaker: "fox2c" });
  check("voices for later chapters", voice.status === 200 && Boolean(voice.body.audioBase64), JSON.stringify(voice).slice(0, 200));
  const bad = await post("chapter", { storyId: id, language: "en", trail: ["safe"] });
  check("a short story has no chapters", bad.status === 422, JSON.stringify(bad));

  console.log("\n# Quota");
  psql("rm_verify", "update rm_usage set credits = 60 where scope = 'global'");
  ip = "10.1.1.3";
  const status = await post("status", {});
  check("status reports no stories left", status.body.remainingStories === 0, JSON.stringify(status.body));
  check("a new story answers 402 (client goes to Showcase Mode)", (await post("brief", formOf({ mode: "open", text: "a new idea" }))).status === 402);
  check("a spoken answer answers 402", (await answer("anything")).status === 402);
  check("buttons still work with no credits", (await post("answer", formOf({ storyId: id, choice: "unsafe" }))).body.verdict === "unsafe");
  check("an already written ending still plays", Boolean(await get("ending-1", { verdict: "unsafe" })));
} catch (e) {
  failed++;
  console.log("FAIL run stopped:", e.stack);
} finally {
  process.kill(-app.pid);
  mock.close();
}
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
