// Phase 1E gate through the real UI on a phone-sized viewport.
// Needs a running server with SARVAM_API_KEY, and Playwright (not a project
// dependency): npm i --no-save playwright && npx playwright install chromium
//   node scripts/e2e-ui.mjs http://localhost:3000 [spoken1.wav spoken2.wav ...]
// Each WAV is played into Chromium's fake microphone. Spends about 1-2 credits a story.
//
// Phase 3 gate (30 unseen prompts, about 150 credits): start the server with
// DAILY_CREDIT_CAP=200, then
//   IDEAS=scripts/gate30.json node scripts/e2e-ui.mjs http://localhost:3000 --yes
// All 30 must play to an ending; then a person scores .shots/e2e-*-question.png
// and -scene.png for recognisable heroes (at least 24 of 30).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { passSetup } from "./lib-ui.mjs";

const [base = "http://localhost:3000", ...clips] = process.argv.slice(2).filter((a) => a !== "--yes");
const gate = process.env.IDEAS ? JSON.parse(readFileSync(process.env.IDEAS, "utf8")) : null;
if (gate && !process.argv.includes("--yes")) {
  console.log(`${gate.length} stories, about ${gate.length * 5} credits. Nothing was sent. Add --yes to spend it.`);
  process.exit(0);
}
const TYPED = [
  "A peacock who repairs bicycles in the market",
  "एक हाथी जो बारिश में छाता ढूँढता है",
  "A child finds a fallen electric wire near school",
  "ஒரு காகம் பட்டம் விடுகிறது",
  "একটি বিড়াল রান্নাঘরে গ্যাসের গন্ধ পায়",
  "A farmer and a tractor meet a buffalo on the road",
  "शाळेतील मुलगा रस्ता ओलांडतो",
  "A dragon who is scared of a pressure cooker",
  "A nurse teaches handwashing to a village",
  "A robot learns to use a hand pump",
];
const ideas = gate ? gate.map((text) => ({ text })) : [...clips.map((clip) => ({ clip })), ...TYPED.slice(0, 10 - clips.length).map((text) => ({ text }))];

async function run({ text, clip }, n) {
  const args = ["--autoplay-policy=no-user-gesture-required"];
  if (clip) args.push("--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${clip}`);
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    permissions: clip ? ["microphone"] : [],
    // A separate address per story, so the three-a-day limit does not stop the run.
    extraHTTPHeaders: { "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.${n}` },
  });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer && this.buffer.duration > 0.4) window.__firstSound ??= performance.now();
      return start.apply(this, a);
    };
  });
  const marks = [];
  const problems = [];
  const drawings = {};
  page.on("console", (m) => m.text().startsWith("[rangmanch]") && marks.push(m.text().slice(12)));
  page.on("pageerror", (e) => problems.push(`page: ${e.message}`));
  page.on("response", async (r) => {
    const path = new URL(r.url()).pathname;
    if (!path.startsWith("/api/")) return;
    if (!r.ok()) problems.push(`${path} ${r.status()}`);
    if (path === "/api/asset") {
      const id = JSON.parse(r.request().postData() ?? "{}").assetId;
      drawings[id] = drawings[id] || r.ok();
    }
  });
  const result = { idea: text ?? `spoken ${clip}`, ok: false, firstSound: null, drawn: "", note: "" };
  try {
    await page.goto(base + "/studio");
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Skip" }).click({ timeout: 3000 }).catch(() => {});
    let submitted;
    if (clip) {
      const mic = page.getByRole("button", { name: /tap to speak/i });
      await mic.click();
      // The clip loops, so stop once one full reading has gone by.
      const seconds = await import("node:fs").then((fs) => (fs.statSync(clip).size - 44) / 96_000);
      await page.waitForTimeout(seconds * 1000 + 700);
      submitted = await page.evaluate(() => performance.now());
      await page.locator("button:visible", { hasText: /tap to stop|stop/i }).or(page.getByRole("button", { name: /stop/i })).first().click();
    } else {
      await page.locator("button:visible", { hasText: /^Type$/ }).click();
      await page.getByPlaceholder("Describe what you want to see").fill(text);
      submitted = await page.evaluate(() => performance.now());
      await page.getByRole("button", { name: "Create" }).click();
    }
    // The setup dialog sits between the idea and the story; time the story from here.
    if (await passSetup(page, 30_000)) submitted = await page.evaluate(() => performance.now());
    // The heroes during scene 1, before any bubble covers them.
    await page.waitForFunction(() => window.__firstSound, null, { timeout: 90_000 }).catch(() => {});
    await page.screenshot({ path: `.shots/e2e-${n}-scene.png` });
    const dock = page.getByRole("region", { name: "Answer the question" });
    await dock.waitFor({ timeout: 150_000 });
    const first = await page.evaluate(() => window.__firstSound ?? null);
    result.firstSound = first ? Number(((first - submitted) / 1000).toFixed(1)) : null;
    await page.screenshot({ path: `.shots/e2e-${n}-question.png` });
    await dock.locator("button.min-h-14, button[class*='min-h-']").nth(n % 2).click();
    await page.getByRole("button", { name: "Watch again" }).waitFor({ timeout: 90_000 });
    await page.screenshot({ path: `.shots/e2e-${n}-ending.png` });
    const all = Object.values(drawings);
    result.drawn = `${all.filter(Boolean).length}/${all.length}`;
    result.ok = first !== null && all.filter(Boolean).length >= Math.ceil(all.length * 0.75);
  } catch (e) {
    result.note = String(e.message).split("\n")[0].slice(0, 160);
    await page.screenshot({ path: `.shots/e2e-${n}-fail.png` }).catch(() => {});
  }
  result.note = [result.note, ...new Set(problems)].filter(Boolean).join("; ");
  result.marks = marks;
  await browser.close();
  return result;
}

const results = [];
const only = process.env.ONLY?.split(",").map(Number);
const todo = ideas.map((idea, n) => [idea, n]).filter(([, n]) => !only || only.includes(n));
for (let i = 0; i < todo.length; i += 2) {
  for (const r of await Promise.all(todo.slice(i, i + 2).map(([idea, n]) => run(idea, n)))) {
    results.push(r);
    console.log(`${r.ok ? "PASS" : "FAIL"} first sound ${r.firstSound ?? "-"}s, drawings ${r.drawn || "-"}: ${r.idea}${r.note ? ` [${r.note}]` : ""}`);
    if (process.env.MARKS) console.log("   ", r.marks.join(" | "));
  }
}
const times = results.map((r) => r.firstSound).filter((t) => t !== null).sort((a, b) => a - b);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} complete${gate ? "" : " (gate: 8 of 10)"}.`);
if (gate) console.log(`Now score the drawings in .shots by eye: recognisable heroes are needed in 24 of 30.`);
if (times.length) console.log(`Time to first sound: median ${times[Math.floor(times.length / 2)]}s, worst ${times.at(-1)}s (target: 6 s or less).`);
