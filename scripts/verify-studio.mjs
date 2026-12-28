// Plumbing check for "Apni Awaaz" and the dubbed reel routes, against a local stand-in (no credits).
//   npm run build, then: node scripts/verify-studio.mjs
import { spawn } from "node:child_process";
import { startMock } from "./mock-sarvam.mjs";

const MOCK = 4611;
const APP = 4610;
const base = `http://127.0.0.1:${APP}`;
const mock = await startMock(MOCK);
const app = spawn("npx", ["next", "start", "-p", String(APP)], {
  env: { ...process.env, SARVAM_BASE_URL: `http://127.0.0.1:${MOCK}`, SARVAM_API_KEY: "server-key-for-tests", DATABASE_URL: "", DAILY_CREDIT_CAP: "200" },
  stdio: "ignore",
  detached: true,
});
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
  if (!ok) failures++;
};
const json = async (path, body, { method = "POST", headers = {} } = {}) => {
  const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const voiceForm = (name, consent = true) => {
  const f = new FormData();
  f.set("file", new Blob([new Uint8Array(4000)], { type: "audio/wav" }), "a.wav");
  f.set("name", name);
  f.set("language", "hi");
  if (consent) f.set("consent", "yes");
  return f;
};
const create = async (name, consent, ip = "1.1.1.1", headers = {}) => {
  const res = await fetch(`${base}/api/voices`, { method: "POST", body: voiceForm(name, consent), headers: { "x-real-ip": ip, ...headers } });
  return { status: res.status, body: await res.json() };
};

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${base}/api/health`).then((r) => r.status < 600, () => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  check("no consent is refused before any upstream call", (await create("Dadi", false)).status === 422 && !mock.log.some((e) => e.path === "/voices/create"));
  const made = await create("Dadi Maa", true);
  check("voice created with a signature", made.status === 200 && made.body.voiceId && made.body.token && made.body.owner === "server", JSON.stringify(made));
  const sent = mock.log.find((e) => e.path === "/voices/create").form;
  check("upstream gets WAV, BCP-47 language and no consent field", sent.type === "audio/wav" && sent.language === "hi-IN" && sent.consent === null, JSON.stringify(sent));
  const { voiceId, token } = made.body;
  const speak = await json("/api/voices/speak", { voiceId, token, language: "or", text: "Namaskar" });
  check("speaks in Odia as od-IN", speak.status === 200 && speak.body.audioBase64 && mock.log.at(-1).form.language === "od-IN", JSON.stringify(speak));
  check("shared key: no signature, no speech", (await json("/api/voices/speak", { voiceId, language: "hi", text: "x" })).status === 403);
  check("shared key: no signature, no delete", (await json("/api/voices", { voiceId, token: "0".repeat(40) }, { method: "DELETE" })).status === 403);
  const gone = await json("/api/voices", { voiceId, token }, { method: "DELETE" });
  check("delete handles 204", gone.status === 200 && gone.body.deleted, JSON.stringify(gone));
  const full = await create("FULL", true, "2.2.2.2");
  check("voice slot limit is named", full.status === 409 && full.body.error === "slots", JSON.stringify(full));
  await create("A", true, "3.3.3.3");
  await create("B", true, "3.3.3.3");
  check("third voice of the day on the shared key is refused", (await create("C", true, "3.3.3.3")).status === 402);
  check("own key is not capped", (await create("D", true, "3.3.3.3", { "x-sarvam-key": "visitor-own-key-123" })).body.owner === "own");

  // Dubbing: create, upload in pieces through the relay, start, poll, fetch.
  const ask = (extra) => ({ action: "create", seconds: 40, source: "hi", target: "or", speakers: 3, name: "reel.mp4", ...extra });
  check("over the duration limit", (await json("/api/dub", ask({ seconds: 400 }))).status === 413);
  check("same language is not a dub", (await json("/api/dub", ask({ target: "hi" }))).status === 422);
  const job = (await json("/api/dub", ask({}), { headers: { "x-real-ip": "4.4.4.4" } })).body;
  const created = mock.log.filter((e) => e.path === "/dubbing/jobs").at(-1).json;
  check("job asks for or-IN, video and srt, voice cloning", created.target_langs[0] === "or-IN" && created.src_lang === "hi-IN" && created.voice_cloning === true && created.num_speakers === 3 && created.export_options.join() === "video,srt");
  check("shared key never hands out the upload address", job.direct === null && job.upload && !job.upload.includes("uploads"), JSON.stringify(job).slice(0, 200));
  const video = new Uint8Array(5_000_000).map((_, i) => i % 251);
  const CHUNK = 3_600_000;
  for (let i = 0; i < 2; i++) {
    const res = await fetch(`${base}/api/dub/upload`, { method: "POST", body: video.slice(i * CHUNK, (i + 1) * CHUNK), headers: { "x-rm-upload": job.upload, "x-rm-index": String(i), "x-rm-count": "2", "x-rm-type": "video/mp4" } });
    check(`upload piece ${i + 1}`, res.status === 200, String(res.status));
  }
  check("block list reassembles the file exactly", Buffer.compare(mock.state.jobs[job.jobId].file, Buffer.from(video)) === 0);
  const bad = await fetch(`${base}/api/dub/upload`, { method: "POST", body: new Uint8Array(10), headers: { "x-rm-upload": "tampered", "x-rm-index": "0", "x-rm-count": "1" } });
  check("a tampered upload address is refused", bad.status === 422);
  const ref = { jobId: job.jobId, token: job.token };
  check("start", (await json("/api/dub", { action: "start", ...ref })).status === 200);
  const first = (await json("/api/dub", { action: "status", ...ref, target: "or" })).body;
  const second = (await json("/api/dub", { action: "status", ...ref, target: "or" })).body;
  check("progress then ready", first.state === "in_progress" && second.state === "ready" && second.srt === true, JSON.stringify([first, second]));
  check("someone else's job is refused", (await json("/api/dub", { action: "status", jobId: job.jobId, target: "or" })).status === 403);
  const file = await fetch(`${base}/api/dub/file`, { method: "POST", body: JSON.stringify({ ...ref, target: "or", type: "video" }), headers: { "content-type": "application/json" } });
  check("dubbed video streams back", file.status === 200 && (await file.arrayBuffer()).byteLength === video.length);
  const tight = (await json("/api/dub", ask({ seconds: 2 }), { headers: { "x-real-ip": "5.5.5.5" } })).body;
  const over = await fetch(`${base}/api/dub/upload`, { method: "POST", body: new Uint8Array(100), headers: { "x-rm-upload": tight.upload, "x-rm-index": "1", "x-rm-count": "2" } });
  check("a short job cannot carry a long film", over.status === 413, String(over.status));
  await json("/api/dub", ask({ seconds: 5 }), { headers: { "x-real-ip": "5.5.5.5" } });
  check("third shared-key dub of the day is refused", (await json("/api/dub", ask({ seconds: 5 }), { headers: { "x-real-ip": "5.5.5.5" } })).status === 402);
} finally {
  process.kill(-app.pid);
  mock.close();
}
console.log(failures ? `\n${failures} failed` : "\nAll studio checks passed");
process.exit(failures ? 1 : 0);
