// The answer rules, free (mock Sarvam): the decision table, and a failing or
// malformed checker must never produce a verdict. Run `npm run build` first.
//   node scripts/verify-answers.mjs
import { execFileSync, spawn } from "node:child_process";
import { importTs } from "./lib.mjs";
import { startMock } from "./mock-sarvam.mjs";

let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && extra ? ` -> ${extra}` : ""}`);
};

const { assess, branchVerdict, hasWords, readable } = await importTs("src/server/branch.ts");
const a = (choice, p, answered, breaks) => ({ branch: { choice, probabilities: { [choice]: p } }, answered: { noul: answered }, breaks: { noul: breaks } });
check("blank and symbols are not words", ["", "   ", "...", "???", "1 2"].every((t) => !hasWords(t)));
check("short words in any script are words", ["no", "नहीं", "தெரியாது"].every(hasWords));
check("clear right answer is safe", assess(a("safe", 0.97, 0.95, 0.05)) === "safe");
check("safe needs an actual answer", assess(a("safe", 0.99, 0.1, 0.05)) === "unanswered");
check("safe needs confidence", assess(a("safe", 0.7, 0.95, 0.05)) === "partial");
check("safe is vetoed when it may break the rule", assess(a("safe", 0.99, 0.95, 0.6)) === "partial");
check("missing veto score never passes", branchVerdict({ branch: { choice: "safe", probabilities: { safe: 1 } }, answered: { noul: 1 } }) === "unclear");
check("missing answered score never passes", branchVerdict({ branch: { choice: "safe", probabilities: { safe: 1 } }, breaks: { noul: 0 } }) === "unclear");
check("hedged rule breaking is wrong", assess(a("unsafe", 0.8, 0.4, 0.96)) === "unsafe");
check("empty reply is unreadable", !readable({}) && branchVerdict({}) === "unclear");

const PG = process.env.VERIFY_PG || "postgresql://postgres:postgres@127.0.0.1:5432";
const psql = (db, q) => execFileSync("psql", [`${PG}/${db}`, "-tAc", q], { stdio: ["ignore", "pipe", "pipe"] }).toString();
psql("postgres", "drop database if exists rm_answers with (force)");
psql("postgres", "create database rm_answers");
const mock = await startMock(4497);
const app = spawn("node_modules/.bin/next", ["start", "-p", "3117"], {
  env: { ...process.env, SARVAM_BASE_URL: "http://127.0.0.1:4497", SARVAM_API_KEY: "mock-key-0000000", DATABASE_URL: `${PG}/rm_answers` },
  stdio: "ignore",
  detached: true,
});
const BASE = "http://127.0.0.1:3117";
const post = async (path, body) => {
  const form = body instanceof FormData;
  const r = await fetch(`${BASE}/api/${path}`, { method: "POST", headers: { "x-forwarded-for": "10.9.9.9", ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const fd = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
try {
  for (let i = 0; i < 60; i++) if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) break; else await new Promise((r) => setTimeout(r, 500));
  const x = (await post("extract", fd({ file: new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }) }))).body.extraction;
  await post("spine", { storyId: x.id, language: null, ruleIds: x.rules.map((r) => r.id) });
  // The mock hears the audio bytes as the words said.
  const say = (words) => post("answer", fd({ storyId: x.id, audio: new Blob([words], { type: "audio/webm" }) }));
  const type = (words) => post("twist", fd({ action: "write", storyId: x.id, language: "en", road: "", text: words }));
  for (const [path, run] of [["spoken", say], ["typed", type]]) {
    for (const marker of ["MOCK-DOWN", "MOCK-GARBAGE"]) {
      const r = await run(`I wait ${marker}`);
      check(`${path}: ${marker} is an error, not a verdict`, r.status >= 500 && !r.body.verdict, `${r.status} ${JSON.stringify(r.body).slice(0, 150)}`);
    }
    const off = await run("i dont know MOCK-OFF");
    check(`${path}: a non-answer earns nothing`, off.status === 200 && !off.body.scenes && off.body.verdict !== "safe", JSON.stringify(off.body).slice(0, 150));
  }
  check("spoken: silence is not judged", (await say("...")).body.verdict === "unclear");
  check("typed: symbols are not judged", (await type("???")).body.status === "unanswered");
  const wrong = await type("MOCK-UNSAFE do it anyway");
  const right = await type("MOCK-SAFE wait at the line");
  check("re-answering updates the verdict", wrong.body.verdict === "unsafe" && right.body.verdict === "safe" && wrong.body.step !== right.body.step, `${wrong.body.verdict} ${right.body.verdict}`);
} finally {
  try { process.kill(-app.pid); } catch {}
  mock.close?.();
}
console.log(failed ? `\n${failed} failed` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
