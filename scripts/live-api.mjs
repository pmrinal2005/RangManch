// Live end-to-end check of the API routes against real Sarvam, through a running
// server that has SARVAM_API_KEY set. Costs roughly 6 credits per run.
//   node scripts/live-api.mjs http://127.0.0.1:3000 ["a story idea"] [lang]
const BASE = process.argv[2] ?? "http://127.0.0.1:3000";
const IDEA = process.argv[3] ?? "a peacock who is a mechanic fixes a broken auto-rickshaw for an old elephant";
const ip = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
let failed = 0;

async function post(path, body) {
  const form = body instanceof FormData;
  const started = Date.now();
  const res = await fetch(`${BASE}/api/${path}`, {
    method: "POST",
    headers: { "x-forwarded-for": ip, ...(form ? {} : { "content-type": "application/json" }) },
    body: form ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})), s: ((Date.now() - started) / 1000).toFixed(1) };
}
const form = (o) => Object.entries(o).reduce((f, [k, v]) => (Array.isArray(v) ? f.set(k, ...v) : f.set(k, v), f), new FormData());
const say = (name, r, ok, info = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${r.status} ${r.s}s ${info}${ok ? "" : ` ${JSON.stringify(r.body).slice(0, 400)}`}`);
};

const brief = await post("brief", form({ mode: "open", text: IDEA }));
say("brief", brief, brief.body.status === "ok", `${brief.body.language} | ${brief.body.title}`);
const storyId = brief.body.storyId;
const lang = process.argv[4] ?? brief.body.language;
const spine = await post("spine", { storyId, language: lang });
const story = spine.body.story;
say("spine", spine, Boolean(story), story ? story.entities.map((e) => `${e.id}${e.hero ? "*" : ""}`).join(" ") : "");
if (!story) process.exit(1);

await Promise.all(story.entities.map(async (e) => {
  const r = await post("asset", { storyId, assetId: e.id });
  const a = r.body.asset;
  say(`asset ${e.id}`, r, Boolean(a), a ? `${a.parts.length} parts${a.reviewed ? " (reviewed/rig)" : ""}` : "");
}));

let lines = [];
for (const part of ["scene-1", "scene-2", "scene-3", "question"]) {
  const r = await post("scenes", { storyId, language: lang, part });
  const sc = r.body.scenes?.[0];
  say(part, r, Boolean(sc), sc ? sc.lines.map((l) => `${l.who}: ${l.text}`).join(" / ") : "");
  if (sc) lines.push(...sc.lines);
}
console.log("question:", story.question.text, "| safe:", story.question.safeLabel, "| unsafe:", story.question.unsafeLabel);

const first = lines[0];
const speaker = story.entities.find((e) => e.id === first?.who)?.id ?? "narrator";
const tts = await post("tts", { storyId, language: lang, lineId: "s1a", text: first.text, speaker });
say("tts", tts, Boolean(tts.body.audioBase64), `${Math.round((tts.body.audioBase64?.length ?? 0) / 1365)} KB`);

// A spoken reply, made with Bulbul, goes back through Saaras and Prism.
const reply = await post("tts", { storyId, language: lang, lineId: "reply", text: story.question.safeLabel, speaker: "narrator" });
if (reply.body.audioBase64) {
  const clip = [new Blob([Buffer.from(reply.body.audioBase64, "base64")], { type: "audio/mpeg" }), "answer.mp3"];
  const heard = await post("answer", form({ storyId, audio: clip }));
  say("answer (voice)", heard, Boolean(heard.body.verdict), `${heard.body.verdict} | heard: ${heard.body.heardEnglish}`);
  const dictated = await post("brief", form({ mode: "open", audio: clip }));
  say("brief (voice)", dictated, dictated.status === 200, `${dictated.body.status} ${dictated.body.language ?? ""} ${dictated.body.brief ?? ""}`);
}
const tapped = await post("answer", form({ storyId, choice: "unsafe" }));
say("answer (button)", tapped, tapped.body.verdict === "unsafe");
for (const part of ["ending-1", "ending-2"]) {
  const r = await post("scenes", { storyId, language: lang, part, verdict: "unsafe" });
  const sc = r.body.scenes?.[0];
  say(part, r, Boolean(sc), sc ? sc.lines.map((l) => l.text).join(" / ") : "");
}
const other = lang === "ta" ? "hi" : "ta";
const tr = await post("translate", { storyId, language: other, sceneIds: ["s1", "s2", "s3", "q"] });
say(`translate ${other}`, tr, tr.body.scenes?.length === 4, `${tr.body.story?.title} | ${tr.body.scenes?.[0]?.lines[0]?.text}`);

console.log(failed ? `\n${failed} step(s) failed.` : "\nAll steps passed.");
process.exit(failed ? 1 : 0);
