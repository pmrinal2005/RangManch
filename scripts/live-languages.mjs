// A whole story (plan, three scenes, question, both endings; no drawings) in each
// of the eleven languages through a running server, checking every line's script.
//   node scripts/live-languages.mjs <url> [lang,lang]      about 5 credits for all
const BASE = process.argv[2] ?? "http://127.0.0.1:3000";
const SCRIPTS = { hi: /[\u0900-\u097f]/, bn: /[\u0980-\u09ff]/, ta: /[\u0b80-\u0bff]/, te: /[\u0c00-\u0c7f]/, mr: /[\u0900-\u097f]/, gu: /[\u0a80-\u0aff]/, kn: /[\u0c80-\u0cff]/, ml: /[\u0d00-\u0d7f]/, pa: /[\u0a00-\u0a7f]/, or: /[\u0b00-\u0b7f]/, en: /[a-z]/i };
const only = process.argv[3]?.split(",");
let failed = 0;
for (const [lang, script] of Object.entries(SCRIPTS).filter(([l]) => !only || only.includes(l))) {
  const ip = `10.6.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const post = async (path, body) => {
    const form = body instanceof FormData;
    const res = await fetch(`${BASE}/api/${path}`, { method: "POST", headers: { "x-forwarded-for": ip, ...(form ? {} : { "content-type": "application/json" }) }, body: form ? body : JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const started = Date.now();
  const problems = [];
  const form = new FormData();
  form.set("mode", "open");
  form.set("text", "A crow flies a kite and it gets stuck on an electric pole");
  const brief = await post("brief", form);
  const storyId = brief.body.storyId;
  const spine = await post("spine", { storyId, language: lang });
  const story = spine.body.story;
  let sample = "";
  if (!story) problems.push(`spine ${spine.status}`);
  else {
    const texts = [story.question.text, story.question.reask, story.question.safeLabel, story.question.unsafeLabel];
    const scenes = async (part, extra = {}) => {
      const r = await post("scenes", { storyId, language: lang, part, ...extra });
      if (r.body.scenes) texts.push(...r.body.scenes[0].lines.map((l) => l.text));
      else problems.push(`${part} ${r.status}`);
    };
    for (const part of ["scene-1", "scene-2", "scene-3"]) await scenes(part);
    const answer = new FormData();
    answer.set("storyId", storyId);
    answer.set("choice", "safe");
    await post("answer", answer);
    for (const part of ["ending-1", "ending-2"]) await scenes(part, { verdict: "safe" });
    const wrong = texts.filter((t) => !script.test(t));
    if (wrong.length) problems.push(`wrong script: ${wrong[0]}`);
    if (!story.entities.some((e) => /crow/i.test(e.name))) problems.push("no crow in the cast");
    sample = story.question.text;
  }
  if (problems.length) failed++;
  console.log(`${problems.length ? "FAIL" : "PASS"} ${lang} ${((Date.now() - started) / 1000).toFixed(0)}s ${sample}${problems.length ? ` [${problems.join(", ")}]` : ""}`);
}
process.exit(failed ? 1 : 0);
