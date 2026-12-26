// Live smoke test of all eleven languages: native story text, a Bulbul voice,
// and a translation back to English to read for drift.
//   node scripts/smoke-languages.mjs          prints the estimate only
//   node scripts/smoke-languages.mjs --yes    about 2 credits
import { mkdirSync, writeFileSync } from "node:fs";
import { importTs, sarvam } from "./lib.mjs";

const LANGS = {
  hi: ["Hindi", /[\u0900-\u097f]/], bn: ["Bengali", /[\u0980-\u09ff]/], ta: ["Tamil", /[\u0b80-\u0bff]/], te: ["Telugu", /[\u0c00-\u0c7f]/],
  mr: ["Marathi", /[\u0900-\u097f]/], gu: ["Gujarati", /[\u0a80-\u0aff]/], kn: ["Kannada", /[\u0c80-\u0cff]/], ml: ["Malayalam", /[\u0d00-\u0d7f]/],
  pa: ["Punjabi in Gurmukhi script", /[\u0a00-\u0a7f]/], or: ["Odia", /[\u0b00-\u0b7f]/], en: ["English", /[a-z]/i],
};
console.log("11 languages. Estimate 2 credits.");
if (!process.argv.includes("--yes")) {
  console.log("Nothing was sent. Add --yes to spend it.");
  process.exit(0);
}
const { VOICES } = await importTs("src/server/voices.ts");
const code = (l) => (l === "or" ? "od-IN" : `${l}-IN`);
mkdirSync(".shots/voices", { recursive: true });
let failed = 0;
for (const [lang, [name, script]] of Object.entries(LANGS)) {
  const problems = [];
  let line = "";
  let english = "";
  const chat = await sarvam("/v2/chat/completions", {
    json: {
      model: process.env.STORY_MODEL || "sarvam-105b-conversations",
      messages: [
        { role: "system", content: `Reply with JSON {"line": "..."}: one short storybook sentence written in ${name}.` },
        { role: "user", content: "A monkey finds a red umbrella in the rain." },
      ],
      max_tokens: 200,
      response_format: { type: "json_object" },
    },
  });
  try {
    line = JSON.parse(chat.body.choices[0].message.content.replace(/^\s*```(?:json)?|```\s*$/g, "")).line;
    if (!script.test(line)) problems.push("wrong script");
  } catch {
    problems.push(`story ${chat.status}`);
  }
  if (line) {
    const tts = await sarvam("/text-to-speech", { json: { text: line, language_code: code(lang), model: "bulbul:v4-flash", speaker: VOICES[lang].narrator, output_audio_codec: "mp3" } });
    if (tts.ok && tts.body.audios?.[0]) writeFileSync(`.shots/voices/${lang}.mp3`, Buffer.from(tts.body.audios[0], "base64"));
    else problems.push(`voice ${tts.status}`);
    if (lang !== "en") {
      const tr = await sarvam("/translate", { json: { input: line, source_language_code: code(lang), target_language_code: "en-IN", model: "sarvam-translate:v1" } });
      english = tr.body.translated_text ?? "";
      if (!english) problems.push(`translate ${tr.status}`);
    }
  }
  if (problems.length) failed++;
  console.log(`${problems.length ? "FAIL" : "PASS"} ${lang}: ${line}${english ? ` | ${english}` : ""}${problems.length ? ` [${problems.join(", ")}]` : ""}`);
}
console.log(`\n${11 - failed}/11 passed. Voices saved in .shots/voices for a speaker to check.`);
process.exit(failed ? 1 : 0);
