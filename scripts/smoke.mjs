// Blueprint section 12 smoke test. Costs well under 2 credits.
//   node scripts/smoke.mjs
import { writeFileSync } from "node:fs";
import { importTs, sarvam, testPng } from "./lib.mjs";

const report = [];
const say = (s) => {
  console.log(s);
  report.push(s);
};

const models = await sarvam("/v2/models", { method: "GET" });
const ids = (models.body.data ?? []).map((m) => m.id);
say(`GET /v2/models -> ${models.status}`);
for (const id of ["sarvam-105b", "sarvam-105b-conversations", "sarvam-prism", "clef", "deepseekv4.1-flash-1214", "qwen38-27b", "gemma4", "glm5.3-flash"]) say(`  ${ids.includes(id) ? "listed " : "MISSING"} ${id}`);

say("\nsarvam-105b reasoning control (status, reasoning_content, reasoning tokens)");
for (const [label, extra] of [["none", { reasoning_effort: "none" }], ["null", { reasoning_effort: null }], ["omitted", {}]]) {
  const r = await sarvam("/v2/chat/completions", { json: { model: "sarvam-105b", messages: [{ role: "user", content: "Say OK." }], max_tokens: 600, ...extra } });
  const m = r.body.choices?.[0]?.message ?? {};
  say(`  ${label.padEnd(8)} ${r.status}  content_chars=${m.reasoning_content?.length ?? 0}  tokens=${r.body.usage?.completion_tokens_details?.reasoning_tokens ?? "n/a"}  completion=${r.body.usage?.completion_tokens}`);
}

const clef = await sarvam("/v2/systemone", {
  json: { model: "clef", state: "A drawing.", images: [`data:image/png;base64,${testPng().toString("base64")}`], questions: { what: { type: "choice", instructions: "What does this drawing show?", criteria: { a: "a black circle", b: "a tree" } } } },
});
say(`\nClef with 256px PNG -> ${clef.status} ${JSON.stringify(clef.body.answers ?? clef.body.error)}${clef.ok ? "" : "  => score by human only"}`);

const prism = await sarvam("/v2/systemone", { json: { model: "sarvam-prism", state: "I will NOT switch it on.", questions: { on: { type: "noul", instructions: "Does the speaker intend to switch it on?" } } } });
say(`Prism negation test -> ${prism.status} noul=${prism.body.answers?.on?.noul} (should be low)`);

say("\nBulbul v4 Flash: one call per language with every mapped voice's narrator");
const { VOICES } = await importTs("src/server/voices.ts");
const hello = { hi: "नमस्ते", bn: "নমস্কার", ta: "வணக்கம்", te: "నమస్కారం", mr: "नमस्कार", gu: "નમસ્તે", kn: "ನಮಸ್ಕಾರ", ml: "നമസ്കാരം", pa: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", or: "ନମସ୍କାର", en: "Hello" };
for (const [lang, set] of Object.entries(VOICES)) {
  const r = await sarvam("/text-to-speech", { json: { text: hello[lang], language_code: lang === "or" ? "od-IN" : `${lang}-IN`, model: "bulbul:v4-flash", speaker: set.narrator } });
  say(`  ${lang} ${set.narrator.padEnd(28)} ${r.status} ${r.ok ? `${r.seconds.toFixed(1)}s` : JSON.stringify(r.body.error?.message)}`);
}
writeFileSync("scripts/smoke-report.txt", report.join("\n") + "\n");
console.log("\nSaved to scripts/smoke-report.txt");
