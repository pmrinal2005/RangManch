// A local stand-in for api.sarvam.ai, used by scripts/verify-pipeline.mjs.
// It checks plumbing (what the app sends, what it does with replies). It says
// nothing about model quality and costs nothing.
import { createServer } from "node:http";

const LONG_RULE =
  "Before entering bay four after any leak, stop at the yellow line, tell the shift supervisor what you can see from there, wait until the area is declared clear on the board, and never step over the barrier tape or move the warning cones to take a shortcut.";
export const RULES = [
  { text: "Wear gloves and goggles before touching a spill.", consequence: "Acid burns the skin." },
  { text: LONG_RULE, consequence: "" },
];

const scene = (who, text, sourcePath = "") => ({ backdrop: "bazaar", actors: [{ id: who, action: "idle", mood: "happy" }], relations: [], focus: "wide", lines: [{ speakerId: who, text }], sourcePath });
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

function decision(model, q, key, body) {
  if (q.type === "noul") {
    if (key === "breaks") return { noul: String(body.state.answerEn).includes("MOCK-VETO") ? 0.9 : 0.05 };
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
    pick = said.includes("MOCK-UNSAFE") ? "unsafe" : said.includes("MOCK-OFF") ? "unclear" : "safe";
    if (said.includes("MOCK-LOW")) p = 0.7;
  } else if (key === "language") pick = "en";
  else if (model === "clef") {
    // The peacock fails the blind test (read as a tree), everything else passes.
    const failing = ids.find((i) => q.criteria[i] === "peacock");
    pick = failing ? ids.find((i) => q.criteria[i] === "tree") : ids.find((i) => q.criteria[i] === "crow");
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
          if (json.response_format.json_schema?.name === "drawing") out = drawing(user.includes("mistaken for \"") ? "repaired" : "first");
          else if (system.startsWith("You name a short storybook")) out = { title: "Peacock and crow", brief: "A peacock and a crow." };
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
            if (system.includes("write scenes 2 and 3"))
              out = { scenes: [scene(who, drill ? "INVENTED: the drum will explode." : "The wheel came off."), scene(who, "Look at that wire.")] };
            else out = { safe: [scene(who, "We wait."), scene(who, "All is well.")], unsafe: [scene(who, "Oh no."), scene(who, "We learned.")] };
          }
          return send({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(out) } }] });
        }
        if (path === "/v2/systemone") {
          const json = (entry.json = JSON.parse(body));
          return send({ answers: Object.fromEntries(Object.entries(json.questions).map(([k, q]) => [k, decision(json.model, q, k, json)])) });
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
