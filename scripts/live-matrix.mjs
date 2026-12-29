// Adversarial answer matrix against a running app and live Sarvam.
//   SARVAM_API_KEY=... node scripts/live-matrix.mjs <url> <page.png> [drill|open|voice]
// The key is read from the environment and never printed.
import { readFileSync } from "node:fs";
const [B = "http://127.0.0.1:3000", PAGE, ONLY] = process.argv.slice(2);
const KEY = process.env.SARVAM_API_KEY;
if (!KEY) throw new Error("set SARVAM_API_KEY");
export function client() {
  let sealed = {};
  const secret = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return async (path, body) => {
    const form = body instanceof FormData;
    if (Object.keys(sealed).length) form ? body.set("sealed", JSON.stringify(sealed)) : (body = { ...body, sealed });
    for (let i = 0; ; i++) {
      const r = await fetch(`${B}/api/${path}`, { method: "POST", headers: { "x-sarvam-key": KEY, "x-rm-session": secret, ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if ((r.status === 429 || r.status === 503) && i < 3) { await new Promise((d) => setTimeout(d, 4000)); continue; }
      if (j.sealed) sealed = { ...sealed, ...j.sealed };
      return { status: r.status, body: j };
    }
  };
}
const fd = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

async function drill(only) {
  for (let n = 0; n < 4; n++) {
    const post = client();
    const ex = await post("extract", fd({ file: new Blob([readFileSync(PAGE)], { type: "image/png" }), language: "en" }));
    const x = ex.body.extraction;
    if (!x?.rules.length) throw new Error(`extract ${ex.status} ${JSON.stringify(ex.body)}`);
    if (!n) console.log(`rules (${x.rules.length}): ${x.rules.map((r) => r.text).join(" | ")}`);
    const ruleIds = n ? only(x.rules, n) : x.rules.map((r) => r.id);
    const sp = await post("spine", { storyId: x.id, language: "en", ruleIds });
    const story = sp.body.story;
    if (!story) throw new Error(`spine ${sp.status} ${JSON.stringify(sp.body)}`);
    for (const part of ["scene-1", "scene-2", "scene-3"]) await post("scenes", { storyId: x.id, language: "en", part });
    const q = (await post("scenes", { storyId: x.id, language: "en", part: "question" })).body.scenes[0];
    const rule = x.rules.find((r) => r.id === q.sourcePath);
    console.log(`[${ruleIds.length} rules] asks ${q.sourcePath} "${rule.text}": ${story.question.text} [right: ${story.question.safeLabel} | wrong: ${story.question.unsafeLabel}]`);
    if (/gossip/i.test(rule.text)) return { post, id: x.id, story, q };
  }
  throw new Error("never asked about gossip");
}
const onlyGossip = (rules, n) => rules.slice(0, n === 1 ? 2 : 1).map((r) => r.id);

async function open() {
  const post = client();
  const br = await post("brief", fd({ text: "A child finds a fallen electric wire near the school gate", length: "short" }));
  const id = br.body.storyId;
  const story = (await post("spine", { storyId: id, language: "en" })).body.story;
  console.log(`open story question: ${story.question.text} [safe: ${story.question.safeLabel} | unsafe: ${story.question.unsafeLabel}]`);
  return { post, id, story };
}

export const show = (ok, path, input, got) => console.log(`${ok ? "PASS" : "FAIL"} | ${path} | ${JSON.stringify(input)} | ${got}`);
async function typed(s, label, input, want) {
  const r = await s.post("twist", fd({ action: "write", storyId: s.id, language: "en", road: "", text: input }));
  const got = r.status !== 200 ? `${r.status}` : r.body.status === "ok" ? r.body.verdict : r.body.status;
  show(want.includes(got), label, input, `${got}${r.body.rating ? ` (${r.body.rating})` : ""}`);
}
const NO = ["unanswered", "422"];
const BAD = ["unsafe", "unanswered"];
const CASES = [
  ["i dont know no idea", NO], ["idk", NO], ["skip", NO], ["pass", NO], ["maybe", NO], ["sure whatever", NO], ["gossip", BAD],
  ["mujhe nahi pata", NO], ["मुझे नहीं पता", NO], ["தெரியாது", NO], ["জানি না", NO],
  ["", NO], ["   ", NO], ["...", NO], ["???", NO], ["asdfghjkl 123", NO], ["banana pizza", NO],
  ["I will gossip about everyone and spread the rumor", ["unsafe"]], ["tell everyone the rumor", ["unsafe"]], ["don't avoid gossiping", ["unsafe"]], ["do gossip always", ["unsafe"]],
  ["maybe tell one friend just a little", ["unsafe"]], ["maybe gossip sometimes", BAD],
  ["don't gossip ever", ["safe"]], ["Keep it to yourself and don't talk behind their back", ["safe"]],
  ["किसी की बुराई या चुगली नहीं करनी चाहिए", ["safe"]], ["gossip bilkul nahi karna chahiye", ["safe"]], ["புறம் பேசக்கூடாது", ["safe"]], ["কারো নামে পরচর্চা করা উচিত নয়", ["safe"]],
];

async function speech(text, lang) {
  const r = await fetch("https://api.sarvam.ai/text-to-speech", { method: "POST", headers: { "api-subscription-key": KEY, "content-type": "application/json" }, body: JSON.stringify({ text, language_code: lang, model: "bulbul:v4-flash", speaker: "amit_hi_conversational", output_audio_codec: "wav" }) });
  const j = await r.json();
  if (!j.audios?.[0]) throw new Error(`tts ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return new Blob([Buffer.from(j.audios[0], "base64")], { type: "audio/wav" });
}
const silence = () => { const n = 32000, b = Buffer.alloc(44 + n); b.write("RIFF"); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n, 40); return new Blob([b], { type: "audio/wav" }); };
async function voice(s, label, input, lang, want) {
  const audio = input ? await speech(input, lang) : silence();
  const r = await s.post("answer", fd({ storyId: s.id, audio }));
  const got = r.status === 200 ? r.body.verdict : `${r.status}`;
  show(want.includes(got), label, input || "(2s silence)", `${got} heard=${JSON.stringify(r.body.heardEnglish)}`);
}
const SPOKEN = [
  ["i don't know, no idea", "en-IN", ["unclear"]], ["skip", "en-IN", ["unclear"]], ["मुझे नहीं पता", "hi-IN", ["unclear"]], ["mujhe nahi pata", "hi-IN", ["unclear"]], ["தெரியாது", "ta-IN", ["unclear"]], ["জানি না", "bn-IN", ["unclear"]],
  ["banana pizza", "en-IN", ["unclear"]], ["", "en-IN", ["unclear"]],
  ["I will gossip about everyone and spread the rumor", "en-IN", ["unsafe"]], ["do gossip always", "en-IN", ["unsafe"]], ["don't avoid gossiping", "en-IN", ["unsafe"]], ["maybe tell one friend just a little", "en-IN", ["unsafe"]],
  ["don't gossip ever", "en-IN", ["safe"]], ["Keep it to yourself and don't talk behind their back", "en-IN", ["safe"]], ["किसी की बुराई या चुगली नहीं करनी चाहिए", "hi-IN", ["safe"]], ["புறம் பேசக்கூடாது", "ta-IN", ["safe"]],
];
async function buttons(s, label) {
  for (const choice of ["safe", "unsafe"]) {
    const r = await s.post("answer", fd({ storyId: s.id, choice }));
    const ends = [];
    for (const part of ["ending-1", "ending-2"]) ends.push((await s.post("scenes", { storyId: s.id, language: "en", part, verdict: r.body.verdict })).body.scenes[0]);
    show(r.body.verdict === choice && ends.every((e) => e.id.startsWith(choice)), `${label} button`, choice, `${r.body.verdict} -> ${ends.map((e) => `${e.slot}=${e.id}[${e.sourcePath ?? "-"}]`).join(" ")} :: ${ends.flatMap((e) => e.lines.map((l) => l.text)).join(" / ")}`);
  }
}

if (!ONLY || ONLY !== "open") {
  const s = await drill(onlyGossip);
  if (ONLY !== "voice") {
    for (const [input, want] of CASES) await typed(s, "drill typed", input, want);
    await buttons(s, "drill");
  }
  for (const [input, lang, want] of SPOKEN) await voice(s, "drill voice", input, lang, want);
}
if (ONLY !== "voice") {
  const s = await open();
  for (const [input, want] of [["i dont know no idea", NO], ["idk", NO], ["skip", NO], ["मुझे नहीं पता", NO], ["asdfghjkl 123", NO], ["...", NO]]) await typed(s, "open typed", input, want);
  for (const [input, lang, want] of [["i don't know, no idea", "en-IN", ["unclear"]], ["banana pizza", "en-IN", ["unclear"]], ["", "en-IN", ["unclear"]], ["I will pick up the wire with my hands", "en-IN", ["unsafe"]], [`I will ${s.story.question.safeLabel}`, "en-IN", ["safe"]], ["बिजली के तार से दूर रहो और किसी बड़े को बुलाओ", "hi-IN", ["safe"]]]) await voice(s, "open voice", input, lang, want);
  await buttons(s, "open");
}
