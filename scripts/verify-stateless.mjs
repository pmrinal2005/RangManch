// The "typed story shows a sample" bug, reproduced and guarded: Vercel-like, no
// database, two separate server instances that share no memory. Free (mock Sarvam).
// Run `npm run build` first.   node scripts/verify-stateless.mjs
import { spawn } from "node:child_process";
import { startMock } from "./mock-sarvam.mjs";

const mock = await startMock(4498);
const start = (port, extra) =>
  spawn("node_modules/.bin/next", ["start", "-p", String(port)], {
    env: { ...process.env, VERCEL: "1", DATABASE_URL: "", SARVAM_BASE_URL: "http://127.0.0.1:4498", SARVAM_API_KEY: "mock-key-0000000", ...extra },
    stdio: "ignore",
    detached: true,
  });
const apps = [start(3121), start(3122), start(3123, { SARVAM_API_KEY: "" })];
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && extra ? ` -> ${extra}` : ""}`);
};

const held = {};
let turn = 0;
/** What the browser now sends: its own secret, which does not change with the Sarvam key. */
const SESSION = "a".repeat(64);
const OTHER_SESSION = "b".repeat(64);
/** Behaves like src/lib/api.ts, and lands on a different instance every time. */
async function post(path, body, { port, headers = {}, sealed } = {}) {
  const form = body instanceof FormData;
  const id = form ? body.get("storyId") : body.storyId;
  const carry = sealed ?? (held[id] ? { [id]: held[id] } : undefined);
  if (carry) form ? body.set("sealed", JSON.stringify(carry)) : (body = { ...body, sealed: carry });
  const r = await fetch(`http://127.0.0.1:${port ?? 3121 + (turn++ % 2)}/api/${path}`, { method: "POST", headers: { "x-rm-session": SESSION, ...headers, ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
  const json = await r.json().catch(() => ({}));
  for (const [k, v] of Object.entries(json.sealed ?? {})) held[k] = { ...held[k], ...v };
  return { status: r.status, body: json };
}
const formOf = (o) => Object.entries(o).reduce((f, [k, v]) => (f.set(k, v), f), new FormData());

try {
  for (const port of [3121, 3122, 3123]) {
    for (let i = 0; i < 60; i++) {
      if (await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.ok, () => false)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  const brief = await post("brief", formOf({ mode: "open", text: "a peacock and a crow fix a cart" }));
  const id = brief.body.storyId;
  check("typed idea makes a new live story, not a sample", brief.body.status === "ok" && brief.body.sample === false && /^rm-/.test(id), JSON.stringify(brief.body).slice(0, 200));
  check("session is handed to the browser, encrypted", Boolean(held[id]?.idea) && !JSON.stringify(held).includes("peacock and a crow"));
  const spine = await post("spine", { storyId: id, language: "en" });
  check("spine on the other instance", spine.status === 200 && spine.body.story.id === id, JSON.stringify(spine).slice(0, 200));
  check("drawing", (await post("asset", { storyId: id, assetId: "peacock" })).status === 200);
  for (const part of ["scene-1", "scene-2", "scene-3", "question"]) {
    const r = await post("scenes", { storyId: id, language: "en", part });
    check(part, r.status === 200 && r.body.scenes?.length === 1, JSON.stringify(r).slice(0, 200));
  }
  check("button answer", (await post("answer", formOf({ storyId: id, choice: "safe" }))).body.verdict === "safe");
  check("ending after the answer", (await post("scenes", { storyId: id, language: "en", part: "ending-1", verdict: "safe" })).status === 200);
  check("language switch", (await post("translate", { storyId: id, language: "hi", sceneIds: ["s1", "q"] })).status === 200);

  const forged = { [id]: { ...held[id], spine: held[id].spine.slice(0, -8) + "AAAAAAA=" } };
  // 410: the story cannot be read on this server, so the page starts it again
  // instead of showing "the story got stuck".
  check("a tampered session is refused", (await post("asset", { storyId: id, assetId: "crow" }, { sealed: forged })).status === 410);
  const moved = { [id]: { ...held[id], mode: held[id].idea } };
  check("a field cannot be swapped for another", (await post("asset", { storyId: id, assetId: "crow" }, { sealed: moved })).status === 410);
  const other = await post("asset", { storyId: id, assetId: "crow" }, { headers: { "x-rm-session": OTHER_SESSION } });
  check("another browser cannot read the story", other.status === 410, JSON.stringify(other).slice(0, 200));
  const swapped = await post("asset", { storyId: id, assetId: "crow" }, { headers: { "x-sarvam-key": "another-key-000000" } });
  check("the story survives a changed Sarvam key", swapped.status === 200, JSON.stringify(swapped).slice(0, 200));

  const page = new FormData();
  page.set("file", new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "page.png");
  const read = await post("extract", page);
  const drill = read.body.extraction;
  check("drill page read without a database", read.status === 200 && drill?.rules.length > 0, JSON.stringify(read).slice(0, 200));
  const plan = await post("spine", { storyId: drill?.id, language: null });
  check("drill story on the other instance", plan.status === 200 && plan.body.story.mode === "drill", JSON.stringify(plan).slice(0, 200));

  const none = await post("brief", formOf({ mode: "open", text: "a robot bakes bread" }), { port: 3123 });
  check("no key anywhere: asks for one instead of showing a sample", none.body.status === "nokey", JSON.stringify(none.body));
  const own = await post("brief", formOf({ mode: "open", text: "a robot bakes bread" }), { port: 3123, headers: { "x-sarvam-key": "visitor-key-000000" } });
  check("visitor's own key works with no server key and no database", own.body.status === "ok" && own.body.sample === false, JSON.stringify(own.body).slice(0, 200));
} finally {
  for (const app of apps) process.kill(-app.pid);
  mock.close();
}
console.log(failed ? `\n${failed} checks failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
