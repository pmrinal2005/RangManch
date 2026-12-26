// Phase 1E gate: 10 ideas against a running app, with time to first sound.
//   node scripts/verify.mjs https://your-app.vercel.app <your-sarvam-key>
// Uses your key, so the site's daily limit does not apply. Spends about 40-50 credits.
const [base, key = process.env.SARVAM_API_KEY] = process.argv.slice(2);
if (!base || !key || !process.argv.includes("--yes")) {
  console.log("Usage: node scripts/verify.mjs <url> <key> --yes   (about 40-50 credits for 10 stories)");
  process.exit(0);
}
const IDEAS = [
  "A peacock who repairs bicycles in the market", "एक हाथी जो बारिश में छाता ढूँढता है", "A child finds a fallen electric wire near school",
  "ஒரு காகம் பட்டம் விடுகிறது", "A nurse teaches handwashing to a village", "একটি বিড়াল রান্নাঘরে গ্যাসের গন্ধ পায়",
  "A farmer and a tractor meet a buffalo on the road", "शाळेतील मुलगा रस्ता ओलांडतो", "A dragon who is scared of a pressure cooker", "A robot learns to use a hand pump",
];
async function post(path, body) {
  const form = body instanceof FormData;
  const res = await fetch(`${base}/api/${path}`, { method: "POST", body: form ? body : JSON.stringify(body), headers: { "x-sarvam-key": key, ...(form ? {} : { "content-type": "application/json" }) } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} ${res.status} ${JSON.stringify(json)}`);
  return json;
}
let passed = 0;
for (const idea of IDEAS) {
  const start = Date.now();
  const since = () => ((Date.now() - start) / 1000).toFixed(1);
  try {
    const form = new FormData();
    form.set("text", idea);
    const brief = await post("brief", form);
    if (brief.status !== "ok") throw new Error(brief.status);
    const { storyId, language } = brief;
    const { story } = await post("spine", { storyId, language });
    const say = (l) => post("tts", { storyId, language, lineId: l.id, text: l.text, speaker: l.who });
    const first = (await post("scenes", { storyId, language, part: "scene-1" })).scenes[0];
    await say(first.lines[0]);
    const firstSound = since();
    const draws = story.entities.map((e) => post("asset", { storyId, assetId: e.assetId }).catch(() => post("asset", { storyId, assetId: e.assetId, repair: true })).then(() => 1, () => 0));
    const drawn = (await Promise.all(draws)).reduce((a, b) => a + b, 0);
    for (const part of ["scene-2", "scene-3", "question"]) for (const l of (await post("scenes", { storyId, language, part })).scenes[0].lines) await say(l);
    const answer = new FormData();
    answer.set("storyId", storyId);
    answer.set("choice", "safe");
    await post("answer", answer);
    for (const part of ["ending-1", "ending-2"]) for (const l of (await post("scenes", { storyId, language, part, verdict: "safe" })).scenes[0].lines) await say(l);
    const complete = drawn >= Math.ceil(story.entities.length * 0.75);
    passed += complete ? 1 : 0;
    console.log(`${complete ? "PASS" : "FAIL"} ${language} first sound ${firstSound}s, total ${since()}s, drawings ${drawn}/${story.entities.length}: ${idea}`);
  } catch (e) {
    console.log(`FAIL ${since()}s ${idea}: ${e.message.slice(0, 200)}`);
  }
}
console.log(`\n${passed}/10 complete (gate: 8). Target time to first sound: 6 s or less.`);
