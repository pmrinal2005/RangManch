// A local stand-in for api.sarvam.ai, used by scripts/verify-pipeline.mjs.
// It checks plumbing (what the app sends, what it does with replies). It says
// nothing about model quality and costs nothing.
import { createServer } from "node:http";
import { inflateSync } from "node:zlib";

const LONG_RULE =
  "Before entering bay four after any leak, stop at the yellow line, tell the shift supervisor what you can see from there, wait until the area is declared clear on the board, and never step over the barrier tape or move the warning cones to take a shortcut.";
export const RULES = [
  { text: "Wear gloves and goggles before touching a spill.", consequence: "Acid burns the skin." },
  { text: LONG_RULE, consequence: "" },
];

export const JUNGLE = "a thick jungle with tall trees, hanging vines and a pond";
const scene = (who, text, sourcePath = "", setting = JUNGLE) => ({ setting, backdrop: "bazaar", actors: [{ id: who, action: "idle", mood: "happy" }], relations: [], focus: "wide", lines: [{ speakerId: who, text }], sourcePath });
const entity = (id, kind, hero) => ({
  id,
  kind,
  hero,
  size: "medium",
  gender: "male",
  age: "adult",
  nameEn: id,
  nameLocal: id,
  descriptionEn: `a ${id}`,
  // Deliberately repeats the target, which must not reach Clef twice.
  confusablesEn: [id, "tree", "tree", "fish"],
});

const openSpine = {
  title: "Peacock and crow",
  brief: "A peacock and a crow fix a cart.",
  entities: [entity("peacock", "creature", true), entity("crow", "creature", true), entity("cart", "object", false)],
  beatsEn: ["They meet.", "A wheel breaks.", "A wire sparks."],
  question: { speakerId: "crow", text: "The wire is sparking. What should we do?", reask: "Tell me, what now?", safeLabel: "Call an adult", unsafeLabel: "Touch it", questionEn: "The wire is sparking. What should we do?", ruleEn: "Do not touch the wire.", sourcePath: "" },
  endingsEn: { safe: "An adult helps.", unsafe: "A small spark startles them." },
  scene1: { ...scene("peacock", "A monkey buys a tree at the market."), actors: [{ id: "peacock", action: "enter", mood: "happy" }, { id: "crow", action: "idle", mood: "neutral" }] },
};

const drillSpine = {
  title: "Bay four",
  brief: "Ravi finds a spill in bay four.",
  entities: [entity("worker", "human", true), entity("drum", "object", false)],
  beatsEn: ["A spill.", "Gear.", "The line."],
  question: { speakerId: "worker", text: "There is a leak. What should I do?", reask: "What now?", safeLabel: "Wait at the line", unsafeLabel: "Step over", questionEn: "There is a leak. What should I do?", ruleEn: "A paraphrase the server must replace.", sourcePath: "rule-2" },
  endingsEn: { safe: "He waits.", unsafe: "He stops." },
  scene1: scene("worker", "There is a spill by the drum."),
};

/** A painting with one deliberately malformed shape, which must be dropped on its own. */
export const painting = () => ({
  sky: "#BFE3F2",
  ground: "#8A6B3F",
  horizon: 430,
  celestial: [{ type: "ellipse", cx: 290, cy: 110, rx: 26, ry: 26, fill: "#F8D45C" }],
  far: [{ type: "path", d: "M0 360 Q90 290 180 350 T360 330 L360 430 L0 430 Z", fill: "#6FA574" }],
  mid: [
    { type: "rect", x: 20, y: 250, w: 22, h: 180, fill: "#7A4F2B" },
    { type: "ellipse", cx: 30, cy: 240, rx: 60, ry: 56, fill: "#2F7D45" },
    { type: "rect", x: 310, y: 230, w: 24, h: 200, fill: "#7A4F2B" },
    { type: "ellipse", cx: 322, cy: 224, rx: 66, ry: 60, fill: "#3C8A4E" },
    { type: "polygon", points: [[120, 430], [170, 370], [220, 430]], fill: "#4C9A57" },
    { type: "ellipse", cx: 9000, cy: 1, rx: -4, ry: 2, fill: "not-a-colour" },
  ],
  floor: [{ type: "ellipse", cx: 180, cy: 560, rx: 90, ry: 24, fill: "#5FA8C9" }],
});

const who = (name, hero, kind = "creature") => ({ ...entity(name, kind, hero), confusablesEn: ["tree", "fish", "house", "kettle"] });
export const CAST = ["lion", "monkey", "elephant", "tiger", "dog", "rabbit", "crow"];

/** Is this the peacock's picture? Looks for its blue in an 8-bit RGBA or RGB PNG. */
function looksLikePeacock(dataUrl) {
  try {
    const png = Buffer.from(dataUrl.split(",")[1], "base64");
    const width = png.readUInt32BE(16);
    const bpp = png[25] === 6 ? 4 : 3;
    const idat = [];
    for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) if (png.toString("ascii", at + 4, at + 8) === "IDAT") idat.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
    const raw = inflateSync(Buffer.concat(idat));
    const stride = width * bpp;
    let prior = Buffer.alloc(stride);
    let blue = 0;
    for (let at = 0; at < raw.length; at += stride + 1) {
      const filter = raw[at];
      const row = Buffer.from(raw.subarray(at + 1, at + 1 + stride));
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? row[i - bpp] : 0;
        const b = prior[i];
        const c = i >= bpp ? prior[i - bpp] : 0;
        const p = a + b - c;
        const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
        row[i] = (row[i] + [0, a, b, (a + b) >> 1, paeth][filter]) & 255;
      }
      for (let i = 0; i < stride; i += bpp) if (Math.abs(row[i] - 37) < 14 && Math.abs(row[i + 1] - 99) < 14 && Math.abs(row[i + 2] - 184) < 14) blue++;
      prior = row;
    }
    return blue > 500;
  } catch {
    return false;
  }
}

const drawing = (tag) => ({
  viewBox: [0, 0, 100, 100],
  parts: [{ name: tag, z: 0, pivot: [50, 90], motion: "idle", shapes: [{ type: "ellipse", cx: 50, cy: 60, rx: 30, ry: 34, fill: tag === "repaired" ? "accent" : "primary" }] }],
  face: null,
  anchors: { ground: [50, 94], top: [50, 26] },
});

function wav() {
  const n = 1600;
  const b = Buffer.alloc(44 + n);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  b.fill(128, 44);
  return b.toString("base64");
}

async function formOf(req, body) {
  return new Response(body, { headers: { "content-type": req.headers["content-type"] } }).formData();
}

function decision(model, q, key, body, state = {}) {
  if (q.type === "noul") {
    if (key === "breaks") return { noul: String(body.state.answerEn).includes("MOCK-VETO") ? 0.9 : 0.05 };
    if (key === "answered") return { noul: /MOCK-OFF|i dont know/i.test(String(body.state.answerEn)) ? 0.05 : 0.95 };
    if (key === "idea") return { noul: /MOCK-OFF|i dont know/i.test(String(body.state.listenerSaid)) ? 0.05 : 0.95 };
    if (/Is the translation correct/.test(q.instructions)) return { noul: / Translation: ".*WRONG/.test(q.instructions) ? 0.1 : 0.95 };
    return { noul: /INVENTED/.test(q.instructions) ? 0.1 : 0.95 };
  }
  const ids = Object.keys(q.criteria);
  let pick = ids[0];
  let p = 0.95;
  if (key === "rating") {
    const said = String(body.state.listenerSaid);
    pick = said.includes("MOCK-UNSAFE") ? "risky" : said.includes("MOCK-PARTLY") ? "caution" : "safe";
  } else if (key === "branch") {
    const said = String(body.state.answerEn);
    // The drill quiz is proved by marking its own two buttons.
    pick = said === body.state.unsafeButton || /MOCK-UNSAFE|MOCK-PARTLY/.test(said) ? "unsafe" : said.includes("MOCK-OFF") ? "unclear" : "safe";
    if (said.includes("MOCK-PARTLY")) p = 0.6;
    if (said.includes("MOCK-LOW")) p = 0.7;
  } else if (key === "language") pick = "en";
  else if (model === "clef") {
    // The peacock fails the blind test (read as a tree), everything else passes.
    // Cast-mates are offered too, so the subject comes from the test or the picture.
    const target = state.clefTarget ?? (looksLikePeacock(body.images[0]) ? "peacock" : "crow");
    if (state.clefAnswer) return state.clefAnswer(ids, q.criteria);
    const seen = target === "peacock" ? "tree" : target;
    pick = ids.find((i) => q.criteria[i] === seen) ?? ids[0];
  }
  return { choice: pick, probabilities: Object.fromEntries(ids.map((i) => [i, i === pick ? p : (1 - p) / (ids.length - 1)])) };
}

/* Content Studio stand-ins: cloned voices and one-language dubbing jobs. */
async function studio(req, res, path, body, entry, port, state, send) {
  const url = new URL(path, "http://x");
  const p = url.pathname;
  if (p === "/voices/create") {
    const form = await formOf(req, body);
    const file = form.get("file");
    entry.form = { name: form.get("name"), language: form.get("language"), type: file.type, size: file.size, consent: form.get("consent") };
    if (form.get("name").includes("FULL")) return send({ error: { code: "TIER_LIMIT_REACHED", message: "limit" } }, 403), true;
    return send({ status: "success", data: { voice_id: `svc-mock-${++state.n}`, status: "saved" } }, 201), true;
  }
  if (p === "/voices/clone") {
    const form = await formOf(req, body);
    entry.form = { voice: form.get("voice_id"), language: form.get("language_code"), text: form.get("text") };
    if (form.get("text").includes("MOCK-FAIL")) return send({ error: { message: "model down" } }, 500), true;
    return send({ audio_b64: wav() }), true;
  }
  if (p.startsWith("/voices/delete/")) return res.writeHead(204).end(), true;
  if (!p.startsWith("/dubbing/")) return false;
  const [, , kind, id, verb] = p.split("/");
  if (kind === "jobs" && !id) {
    const json = (entry.json = JSON.parse(body));
    const jobId = `dub_${++state.n}`;
    state.jobs[jobId] = { target: json.target_langs[0], blocks: {}, file: null, started: false, polls: 0 };
    return send({ status: "success", data: { job_id: jobId, upload_url: `http://127.0.0.1:${port}/dubbing/uploads/${jobId}?sig=mock` } }), true;
  }
  const job = state.jobs[id];
  if (!job) return send({ status: "error", code: "NOT_FOUND", message: "no job" }, 404), true;
  if (kind === "uploads") {
    entry.size = body.length;
    const comp = url.searchParams.get("comp");
    if (comp === "block") job.blocks[url.searchParams.get("blockid")] = body;
    else if (comp === "blocklist") job.file = Buffer.concat([...body.toString().matchAll(/<Latest>(.*?)<\/Latest>/g)].map((m) => job.blocks[m[1]]));
    else job.file = body;
    return res.writeHead(201).end(), true;
  }
  if (kind === "files") return res.writeHead(200, { "content-type": verb === "srt" ? "text/plain" : "video/mp4" }).end(verb === "srt" ? "1\n00:00:00,000 --> 00:00:02,000\nMock subtitle\n" : job.file), true;
  if (verb === "start") return (job.started = Boolean(job.file)), send({ status: "success", data: {} }), true;
  if (verb === "live-status") {
    job.polls++;
    const status = !job.started ? "queued" : job.polls < 2 ? "in_progress" : "completed";
    return send({ data: { job_id: id, status, progress: status === "completed" ? 100 : 40, current_step_label: "Translating" } }), true;
  }
  if (verb === "export-status") {
    const file = (export_type, k) => ({ target_language: job.target, export_type, status: "completed", download_url: `http://127.0.0.1:${port}/dubbing/files/${id}/${k}` });
    return send({ data: { exports: [file("video", "video"), file("srt", "srt")] } }), true;
  }
  return false;
}

export function startMock(port) {
  const log = [];
  const state = { n: 0, jobs: {} };
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const body = Buffer.concat(chunks);
      const path = req.url;
      const send = (data, status = 200) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
      const entry = { path, method: req.method };
      log.push(entry);
      try {
        if (await studio(req, res, path, body, entry, port, state, send)) return;
        if (path === "/v2/chat/completions") {
          const json = (entry.json = JSON.parse(body));
          const system = json.messages[0].content;
          const user = json.messages[1].content;
          let out;
          if (json.response_format.json_schema?.name === "backdrop") {
            await new Promise((r) => setTimeout(r, state.paintDelay ?? 0));
            out = state.brokenPaint || user.includes("MOCK-BROKEN") ? { sky: "blue" } : user.includes("MOCK-SPARSE") ? { ...painting(), mid: painting().mid.slice(0, 1) } : { ...painting(), sky: state.paintSky ?? painting().sky };
          } else if (json.response_format.json_schema?.name === "drawing" && state.brokenDrawings) out = { parts: [] };
          else if (json.response_format.json_schema?.name === "drawing") out = drawing(user.includes("mistaken for \"") ? "repaired" : "first");
          else if (system.startsWith("You write one quiz question")) out = { text: drillSpine.question.text, reask: drillSpine.question.reask, safeLabel: drillSpine.question.safeLabel, unsafeLabel: drillSpine.question.unsafeLabel, questionEn: drillSpine.question.questionEn };
          else if (system.startsWith("You name a short storybook")) out = { title: "Peacock and crow", brief: "A peacock and a crow." };
          else if (system.includes("plan the whole story") && user.includes("MOCK-CAST"))
            out = {
              ...openSpine,
              entities: [...CAST.map((n, i) => who(n, i < 2)), who("mango", false, "object")],
              question: { ...openSpine.question, speakerId: "lion" },
              scene1: { ...scene("lion", "The lion meets the monkey."), actors: ["lion", "monkey", "elephant", "mango"].map((id) => ({ id, action: "idle", mood: "happy" })) },
            };
          else if (system.includes("plan the whole story")) out = system.includes("SAFETY DRILL") ? drillSpine : openSpine;
          else if (system.includes("TASK: write the twist ending")) {
            const who = user.includes("Rules from the page") ? "worker" : "crow";
            out = { entities: who === "crow" ? [entity("elephant", "creature", false)] : [], scenes: [scene(who === "crow" ? "elephant" : who, "The twist happens."), scene(who, "And they finish.")] };
          } else if (json.messages[0].content.includes("TASK: write chapter")) {
            const n = (system.match(/write chapter (\d+)/) ?? [])[1];
            // One newcomer per chapter, different on each road.
            const who = `fox${n}${user.includes("(daring): ") && user.lastIndexOf("(daring): ") > user.lastIndexOf("(careful): ") ? "d" : "c"}`;
            out = {
              entities: [entity(who, "creature", false)],
              scenes: [scene(who, `Chapter ${n} begins.`), scene("crow", `Chapter ${n} goes on.`), scene(who, `Chapter ${n} turns.`)],
              question: { ...openSpine.question, speakerId: who, text: `Chapter ${n}: which way?` },
              endingsEn: openSpine.endingsEn,
            };
          } else {
            const drill = user.includes("Rules from the page");
            const who = drill ? "worker" : "crow";
            // Five distinct places in one story: one more than may be painted.
            const at = (text, place) => scene(who, text, "", place);
            if (state.manyPlaces)
              out = system.includes("write scenes 2 and 3")
                ? { scenes: [at("To the sea.", "a sandy beach with blue waves and a boat"), at("Into the hills.", "snowy mountains with pine forest")] }
                : { safe: [at("Home again.", "MOCK-BROKEN desert with cactus"), at("All is well.", "MOCK-SPARSE city market stalls")], unsafe: [at("Oh no.", JUNGLE), at("We learned.", JUNGLE)] };
            else if (system.includes("write scenes 2 and 3"))
              out = { scenes: [scene(who, drill ? "INVENTED: the drum will explode." : "The wheel came off."), scene(who, "Look at that wire.")] };
            else out = { safe: [scene(who, "We wait."), scene(who, "All is well.")], unsafe: [scene(who, "Oh no."), scene(who, "We learned.")] };
          }
          // A test may move the whole story elsewhere, so its painting is not already cached.
          const content = JSON.stringify(out).replaceAll(JUNGLE, state.place ?? JUNGLE);
          return send({ choices: [{ finish_reason: "stop", message: { content } }] });
        }
        if (path === "/v2/systemone") {
          const json = (entry.json = JSON.parse(body));
          // A marker in what was said rehearses the checker failing.
          if (body.includes("MOCK-DOWN")) return res.writeHead(500, { "content-type": "application/json" }).end("{}");
          if (body.includes("MOCK-GARBAGE")) return send({ answers: {} });
          return send({ answers: Object.fromEntries(Object.entries(json.questions).map(([k, q]) => [k, decision(json.model, q, k, json, state)])) });
        }
        if (path === "/speech-to-text") {
          const form = await formOf(req, body);
          const file = form.get("file");
          const said = await file.text();
          entry.form = { model: form.get("model"), mode: form.get("mode"), keyterms: form.getAll("keyterms"), type: file.type };
          return send({ transcript: said, language_code: "en-IN" });
        }
        if (path === "/translate") {
          const json = (entry.json = JSON.parse(body));
          // The primary model "drifts" on the monkey line, the second one does not.
          const drift = json.model === "sarvam-translate:v1" && json.input.includes("monkey");
          return send({ translated_text: drift ? `WRONG [${json.target_language_code}] a girl buys` : `[${json.target_language_code}] ${json.input}` });
        }
        if (path === "/text-to-speech") {
          entry.json = JSON.parse(body);
          return send({ audios: [wav()] });
        }
        if (path === "/doc-ai/v1/job/extract") {
          const form = await formOf(req, body);
          entry.form = { mode: form.get("mode"), language: form.get("language") };
          return send({ job_id: "job-1", status: "pending" });
        }
        if (path === "/doc-ai/v1/job/job-1/status") return send({ status: "completed" });
        if (path === "/doc-ai/v1/job/job-1/results") {
          const source = (y) => ({ sources: [{ page_num: 1, bbox_norm: [0.1, y, 0.9, y + 0.1] }] });
          return send({
            result: { title: "Bay four rules", rules: RULES },
            annotations: {
              rules: [
                { text: source(0.2), consequence: source(0.32) },
                // Only the wider region box, which must still be used.
                { text: { sources: [{ page_num: 1, region_norm: [0.1, 0.5, 0.9, 0.7] }] } },
              ],
            },
          });
        }
        send({ error: { message: "unknown path" } }, 404);
      } catch (e) {
        send({ error: { message: e.message } }, 500);
      }
    });
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => done({ log, state, close: () => server.close() })));
}
