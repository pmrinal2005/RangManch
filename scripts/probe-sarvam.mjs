/**
 * Probes every Sarvam call shape the app makes, with the real key.
 * Nothing is mocked. Read-only where possible; TTS/STT/chat spend a few fractions of a credit.
 *
 *   SARVAM_API_KEY=... node scripts/probe-sarvam.mjs [--skip-tts] [--skip-chat]
 */
import { importTs } from "./lib.mjs";

const KEY = process.env.SARVAM_API_KEY;
if (!KEY) {
  console.error("Set SARVAM_API_KEY.");
  process.exit(1);
}
const skipTts = process.argv.includes("--skip-tts");
const skipChat = process.argv.includes("--skip-chat");

const { VOICES } = await importTs("src/server/voices.ts");

async function call(path, { method = "POST", json, form } = {}) {
  const t0 = Date.now();
  let res;
  try {
    res = await fetch(`https://api.sarvam.ai${path}`, {
      method,
      headers: { "api-subscription-key": KEY, ...(json ? { "content-type": "application/json" } : {}) },
      body: form ?? (json ? JSON.stringify(json) : undefined),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, body: { error: { message: `fetch failed: ${e.message}` } } };
  }
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  return { status: res.status, ms: Date.now() - t0, body };
}

const detail = (r) => [r.body?.error?.code, r.body?.error?.param, r.body?.error?.message].filter(Boolean).join(" | ").slice(0, 160) || JSON.stringify(r.body).slice(0, 160);
const rows = [];
const check = (group, name, r, ok = r.status >= 200 && r.status < 300) => {
  rows.push({ group, name, status: r.status, ms: r.ms, ok, note: ok ? "" : detail(r) });
  console.log(`${ok ? "ok  " : "FAIL"} ${group.padEnd(12)} ${name.padEnd(46)} ${String(r.status).padStart(3)} ${String(r.ms).padStart(6)}ms ${ok ? "" : detail(r)}`);
};

const SAMPLE = {
  hi: "एक मोर साइकिल ठीक करता है।",
  mr: "एक मोर सायकल दुरुस्त करतो.",
  bn: "একটি ময়ূর সাইকেল ঠিক করে।",
  ta: "ஒரு மயில் சைக்கிளை சரிசெய்கிறது.",
  te: "ఒక నెమలి సైకిల్ మరమ్మత్తు చేస్తుంది.",
  gu: "એક મોર સાયકલ સમારે છે.",
  kn: "ಒಂದು ನವಿಲು ಸೈಕಲ್ ರಿಪೇರಿ ಮಾಡುತ್ತದೆ.",
  ml: "ഒരു മയിൽ സൈക്കിൾ നന്നാക്കുന്നു.",
  pa: "ਇੱਕ ਮੋਰ ਸਾਈਕਲ ਠੀਕ ਕਰਦਾ ਹੈ।",
  or: "ଏକ ମୟୂର ସାଇକେଲ୍ ଠିକ୍ କରେ।",
  en: "A peacock repairs a bicycle.",
};
const bcp = (lang) => (lang === "or" ? "od-IN" : `${lang}-IN`);

/* ---------- models ---------- */
check("models", "GET /v2/models", await call("/v2/models", { method: "GET" }));

/* ---------- decisions: prism brief shape (noul + 11-way choice) ---------- */
const langs = ["hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "or", "en"];
const names = { hi: "Hindi", bn: "Bengali", ta: "Tamil", te: "Telugu", mr: "Marathi", gu: "Gujarati", kn: "Kannada", ml: "Malayalam", pa: "Punjabi", or: "Odia", en: "English" };
check(
  "decisions",
  "prism brief (noul + 11-way language choice)",
  await call("/v2/systemone", {
    json: {
      model: "sarvam-prism",
      state: "a peacock who repairs bicycles",
      questions: {
        suitable: { type: "noul", instructions: "Is this a suitable idea for an animated story shown to children?" },
        language: { type: "choice", instructions: "Which language is this text in?", criteria: Object.fromEntries(langs.map((c) => [c, names[c]])) },
      },
    },
  }),
);

/* ---------- decisions: prism branch shape ---------- */
check(
  "decisions",
  "prism branch (choice + noul veto)",
  await call("/v2/systemone", {
    json: {
      model: "sarvam-prism",
      state: { questionEn: "Should I switch it on?", ruleEn: "Never switch it on with wet hands.", answerEn: "I will not switch it on" },
      questions: {
        branch: { type: "choice", instructions: "Judge the answer.", criteria: { safe: "follows the rule", unsafe: "breaks the rule", unclear: "off topic" } },
        breaks: { type: "noul", instructions: "Does the answer break the rule?" },
      },
    },
  }),
);

/* ---------- decisions: clef with a PNG ---------- */
{
  const zlib = await import("node:zlib");
  const n = 256;
  const raw = Buffer.alloc((n * 3 + 1) * n, 255);
  for (let y = 0; y < n; y++) {
    raw[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      if ((x - 128) ** 2 + (y - 128) ** 2 < 80 ** 2) raw.fill(20, y * (n * 3 + 1) + 1 + x * 3, y * (n * 3 + 1) + 4 + x * 3);
    }
  }
  const table = Array.from({ length: 256 }, (_, i) => {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b) => (b.reduce((c, v) => table[(c ^ v) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    return Buffer.concat([out.subarray(0, body.length + 4), Buffer.from(crc(body).toString(16).padStart(8, "0"), "hex")]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(n, 0);
  head.writeUInt32BE(n, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  const r = await call("/v2/systemone", {
    json: {
      model: "clef",
      state: "A flat storybook drawing on a white background.",
      questions: { what: { type: "choice", instructions: "What does this drawing show?", criteria: { o0: "circle", o1: "kite", o2: "tree", o3: "house", o4: "fish", o5: "unrecognisable" } } },
      images: [`data:image/png;base64,${png.toString("base64")}`],
    },
  });
  check("decisions", "clef with 256px PNG (6 options)", r);
}

/* ---------- speech to text: saaras:v4 translate + keyterms ---------- */
{
  // 1 second of silence as WAV, enough to exercise the request shape.
  const sr = 16000;
  const pcm = Buffer.alloc(sr * 2);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(sr, 24);
  head.writeUInt32LE(sr * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(pcm.length, 40);
  const wav = Buffer.concat([head, pcm]);
  const f = new FormData();
  f.set("file", new Blob([wav], { type: "audio/wav" }), "clip.wav");
  f.set("model", "saaras:v4");
  f.set("mode", "translate");
  f.set("keyterms", JSON.stringify(["Mor", "bicycle", "peacock"]));
  check("stt", "POST /speech-to-text saaras:v4 translate + keyterms", await call("/speech-to-text", { form: f }));
}

/* ---------- dictate ---------- */
{
  const f = new FormData();
  const sr = 16000;
  const pcm = Buffer.alloc(sr * 2);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(sr, 24);
  head.writeUInt32LE(sr * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(pcm.length, 40);
  const wav = Buffer.concat([head, pcm]);
  f.set("file", new Blob([wav], { type: "audio/wav" }), "clip.wav");
  const r = await call("/v2/dictate", { form: f });
  // Silence may legitimately come back empty; only the status shape matters here.
  check("dictate", "POST /v2/dictate (multipart)", r, r.status >= 200 && r.status < 300);
}

/* ---------- translate ---------- */
check("translate", "POST /translate sarvam-translate:v1", await call("/translate", { json: { input: "A peacock repairs a bicycle.", source_language_code: "en-IN", target_language_code: "hi-IN", model: "sarvam-translate:v1" } }));
check("translate", "POST /translate mayura:v1", await call("/translate", { json: { input: "A peacock repairs a bicycle.", source_language_code: "en-IN", target_language_code: "hi-IN", model: "mayura:v1" } }));

/* ---------- chat ---------- */
if (!skipChat) {
  check(
    "chat",
    "sarvam-105b-conversations json_object",
    await call("/v2/chat/completions", {
      json: {
        model: "sarvam-105b-conversations",
        messages: [
          { role: "system", content: 'Reply with one minified JSON object {"title":"...","brief":"..."}' },
          { role: "user", content: "a peacock who repairs bicycles" },
        ],
        max_tokens: 200,
        temperature: 0.4,
        response_format: { type: "json_object" },
      },
    }),
  );
  const drawingSchema = {
    type: "object",
    additionalProperties: false,
    required: ["id", "w", "h", "parts"],
    properties: {
      id: { type: "string" },
      w: { type: "number" },
      h: { type: "number" },
      parts: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "z", "shapes"], properties: { id: { type: "string" }, z: { type: "number" }, shapes: { type: "array", items: { type: "object", additionalProperties: false, required: ["t", "d"], properties: { t: { type: "string" }, d: { type: "string" } } } } } } },
    },
  };
  check(
    "chat",
    "deepseekv4.1-flash-1214 STRICT json_schema (draw)",
    await call("/v2/chat/completions", {
      json: {
        model: "deepseekv4.1-flash-1214",
        messages: [
          { role: "system", content: "Draw a bicycle as JSON. One part, two shapes." },
          { role: "user", content: "bicycle" },
        ],
        max_tokens: 4096,
        temperature: 0.3,
        response_format: { type: "json_schema", json_schema: { name: "drawing", strict: true, schema: drawingSchema } },
        reasoning_effort: "none",
      },
    }),
  );
  check(
    "chat",
    "deepseekv4.1-flash-1214 json_object (fallback shape)",
    await call("/v2/chat/completions", {
      json: {
        model: "deepseekv4.1-flash-1214",
        messages: [
          { role: "system", content: 'Reply with one minified JSON object {"id":"x","w":100,"h":100,"parts":[]}' },
          { role: "user", content: "bicycle" },
        ],
        max_tokens: 400,
        temperature: 0.3,
        response_format: { type: "json_object" },
        reasoning_effort: "none",
      },
    }),
  );
}

/* ---------- every voice name, every language ---------- */
if (!skipTts) {
  for (const [lang, set] of Object.entries(VOICES)) {
    const all = [...new Set([set.narrator, ...set.female, ...set.male, ...(set.child ?? [])])];
    for (const speaker of all) {
      const r = await call("/text-to-speech", {
        json: { text: SAMPLE[lang], language_code: bcp(lang), model: "bulbul:v4-flash", speaker, output_audio_codec: "mp3", speech_sample_rate: 24000 },
      });
      const bytes = r.body?.audios?.[0] ? Buffer.from(r.body.audios[0], "base64").length : 0;
      check("tts", `${lang} ${speaker}`, r, r.status >= 200 && r.status < 300 && bytes > 1000);
    }
  }
}

const bad = rows.filter((r) => !r.ok);
console.log(`\n${rows.length - bad.length}/${rows.length} ok`);
if (bad.length) {
  console.log("\nFAILURES");
  for (const r of bad) console.log(`- [${r.group}] ${r.name}: ${r.status} ${r.note}`);
}
process.exit(bad.length ? 1 : 0);
