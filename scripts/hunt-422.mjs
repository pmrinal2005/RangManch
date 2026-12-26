/**
 * Hunts the "The story got stuck / Something in that request did not work" failure
 * against a Vercel-like deployment, with a visitor key (no server key, no database).
 * Every call mirrors src/lib/api.ts: x-sarvam-key, x-attempt, sealed session carried.
 *
 *   node scripts/hunt-422.mjs http://127.0.0.1:3000 <key> [--full]
 */
const [, , BASE = "http://127.0.0.1:3000", KEY, ...rest] = process.argv;
const FULL = rest.includes("--full");
const sessions = new Map();
/** The browser's own session secret; it never changes with the Sarvam key. */
const SESSION = "c".repeat(64);

async function post(path, body, { key = KEY, attempt = 0 } = {}) {
  const isForm = body instanceof FormData;
  const id = isForm ? body.get("storyId") : body.storyId;
  if (id && sessions.has(id)) {
    const sealed = { [id]: sessions.get(id) };
    if (isForm) body.set("sealed", JSON.stringify(sealed));
    else body.sealed = sealed;
  }
  const t0 = Date.now();
  let res, text;
  try {
    res = await fetch(`${BASE}/api/${path}`, {
      method: "POST",
      body: isForm ? body : JSON.stringify(body),
      headers: { ...(isForm ? {} : { "content-type": "application/json" }), "x-attempt": String(attempt), "x-rm-session": SESSION, ...(key ? { "x-sarvam-key": key } : {}) },
      signal: AbortSignal.timeout(70_000),
    });
    text = await res.text();
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, json: null, text: `fetch failed: ${e.message}` };
  }
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  if (json?.sealed) for (const [sid, fields] of Object.entries(json.sealed)) sessions.set(sid, { ...(sessions.get(sid) ?? {}), ...fields });
  return { status: res.status, ms: Date.now() - t0, json, text };
}

const bad = [];
const note = (name, r) => {
  const ok = r.status >= 200 && r.status < 300;
  const field = r.json?.field ?? r.json?.error ?? "";
  const tag = ok ? "ok  " : "FAIL";
  if (!ok) bad.push(`${name}: ${r.status} ${r.text.slice(0, 220)}`);
  console.log(`${tag} ${name.padEnd(30)} ${String(r.status).padStart(3)} ${String(r.ms).padStart(6)}ms ${ok ? "" : field} ${ok ? JSON.stringify(r.json).slice(0, 110) : ""}`);
  return ok;
};

async function story(label, idea, { lang = null, toLang = null, switchKeyMidway = false, noKeyMidway = false } = {}) {
  console.log(`\n──── ${label} :: ${idea}${toLang ? ` -> ${toLang}` : ""}`);
  const form = new FormData();
  form.set("mode", "open");
  form.set("text", idea);
  const brief = await post("brief", form);
  note("brief", brief);
  if (brief.json?.status !== "ok") return;
  const storyId = brief.json.storyId;
  const language = lang ?? brief.json.language;

  const spine = await post("spine", { storyId, language }, { key: switchKeyMidway ? `${KEY}x` : noKeyMidway ? "" : KEY });
  note("spine", spine);
  const story = spine.json?.story;
  if (!story) return;

  for (const e of story.entities.filter((x) => x.hero)) note(`asset ${e.assetId}`, await post("asset", { storyId, assetId: e.assetId, repair: false }));
  for (const slot of ["scene-1", "scene-2", "scene-3", "question"]) {
    const sc = await post("scenes", { storyId, language, part: slot });
    if (!note(`scenes ${slot}`, sc)) continue;
    const scene = sc.json?.scenes?.[0];
    if (!scene) continue;
    const lines = slot === "question" ? [...scene.lines, { id: story.question.reaskId, text: story.question.reask, who: story.question.asker }] : scene.lines;
    for (const l of lines) {
      const tts = await post("tts", { storyId, language, lineId: l.id, text: l.text, speaker: l.who });
      note(`tts ${l.id}`, tts);
    }
  }
  if (toLang) note(`translate ${toLang}`, await post("translate", { storyId, language: toLang, sceneIds: ["s1", "s2", "s3", "q"] }));
  const ans = await post("answer", (() => {
    const f = new FormData();
    f.set("storyId", storyId);
    f.set("language", language);
    f.set("attempt", "0");
    f.set("choice", "safe");
    return f;
  })());
  note("answer", ans);
  for (const slot of ["ending-1", "ending-2"]) note(`scenes ${slot}`, await post("scenes", { storyId, language, part: slot, verdict: "safe" }));
}

const ideas = FULL
  ? [
      ["english", "A peacock who repairs bicycles in the market", {}],
      ["hindi", "एक हाथी जो बारिश में छाता ढूँढता है", {}],
      ["tamil", "ஒரு காகம் பட்டம் விடுகிறது", {}],
      ["very short", "a cat", {}],
      ["long", "A little girl named Anu finds a kite stuck on an electric wire near her school gate while her grandmother is waiting at home with hot tea and the street dog is barking at a passing bicycle and a crow is watching from the banyan tree and the sun is setting behind the temple and the shopkeeper is closing his shutters, and she wonders whether she should climb the pole or call an adult, and the whole village is watching", {}],
      ["quotes and emoji", `A "peacock" said: don't touch the wire! 🦚`, {}],
      ["language switch", "A dragon who is scared of a pressure cooker", { toLang: "hi" }],
    ]
  : [
      ["english", "A peacock who repairs bicycles in the market", {}],
      ["hindi switch", "एक हाथी जो बारिश में छाता ढूँढता है", { toLang: "en" }],
      ["key changed mid-story", "A crow teaches a child to cross the road", { switchKeyMidway: true }],
      ["key removed mid-story", "A parrot wants to open the tap", { noKeyMidway: true }],
      ["very short", "a cat", {}],
      ["quotes and emoji", `A "peacock" said: don't touch the wire! 🦚`, {}],
    ];

for (const [label, idea, opts] of ideas) {
  try {
    await story(label, idea, opts);
  } catch (e) {
    console.log(`FAIL ${label}: ${e.message}`);
    bad.push(`${label}: ${e.message}`);
  }
}

console.log(`\n${bad.length ? `${bad.length} failing step(s):` : "no failing step"}`);
for (const b of bad) console.log(` - ${b}`);
