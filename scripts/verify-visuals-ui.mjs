// Painted backdrops through the real UI: on time, late, broken, replayed and
// exported as a saved story. Built app + mock Sarvam + real browser, no database,
// free. Run `npm run build` first.
//   node scripts/verify-visuals-ui.mjs        (PLAYWRIGHT may point at another install)
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { passSetup } from "./lib-ui.mjs";
import { startMock } from "./mock-sarvam.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");

const mock = await startMock(4486);
const app = spawn("node_modules/.bin/next", ["start", "-p", "3151"], {
  env: { ...process.env, SARVAM_BASE_URL: "http://127.0.0.1:4486", SARVAM_API_KEY: "mock-key-0000000", DATABASE_URL: "", DAILY_CREDIT_CAP: "200", BACKDROP_MODE: "", DRAW_MODE: "" },
  stdio: "ignore",
  detached: true,
});
const BASE = "http://127.0.0.1:3151";
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && extra ? ` -> ${extra}` : ""}`);
};
mkdirSync(".shots", { recursive: true });

/** Magenta is the stand-in's painted sky: no preset or palette has it. */
const painted = (page) =>
  page.locator(".stage-box canvas").first().evaluate((c) => {
    const [r, g, b] = c.getContext("2d").getImageData(Math.round(c.width / 2), Math.round(c.height * 0.12), 1, 1).data;
    return r > 180 && b > 180 && g < 90;
  });
const playing = (page, n) => page.locator(`[aria-label="Scene ${n}: Playing"]`).first().waitFor({ state: "attached", timeout: 60_000 });

let browser;
async function story(n, { delay = 0, idea = "a peacock and a crow fix a cart" } = {}) {
  mock.state.paintDelay = delay;
  mock.state.paintSky = "#ff00ff";
  // A place of its own, so no story gets another's cached painting.
  mock.state.place = [undefined, "a quiet desert with golden dunes", "a snowy village with wooden huts"][n - 1];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": `10.7.0.${n}` } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/studio");
  await page.getByRole("button", { name: "Skip" }).click({ timeout: 3000 }).catch(() => {});
  await page.getByRole("tab", { name: "Type" }).click();
  await page.locator("#idea").fill(idea);
  await page.getByRole("button", { name: "Create story" }).or(page.getByRole("button", { name: "Create" })).first().click();
  await passSetup(page);
  const from = Date.now();
  await playing(page, 1);
  return { context, page, errors, wait: (Date.now() - from) / 1000 };
}
const finish = async (page) => {
  const dock = page.getByRole("region", { name: "Answer the question" });
  await dock.waitFor({ timeout: 90_000 });
  await dock.locator("button[class*='min-h-']").first().click();
  await page.getByRole("button", { name: "Watch again" }).waitFor({ timeout: 90_000 });
};

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(BASE).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

  // On time, then replayed from this device.
  let s = await story(1);
  await s.page.waitForTimeout(600);
  check("a prompt painting is behind scene 1", await painted(s.page));
  await s.page.screenshot({ path: ".shots/visuals-painted.png" });
  await finish(s.page);
  check("and behind the ending", await painted(s.page));
  const calls = () => mock.log.filter((e) => e.json?.response_format?.json_schema?.name === "backdrop").length;
  check("one place, one painting call", calls() === 1, String(calls()));
  await s.page.waitForTimeout(2500);
  await s.page.goto(BASE + "/studio");
  await s.page.goto(BASE + (await s.page.locator('a[href^="/story/"]').first().getAttribute("href")));
  await s.page.locator(".stage-box canvas").first().waitFor();
  await s.page.waitForTimeout(2500);
  check("a saved story replays with its painting and no new call", (await painted(s.page)) && calls() === 1);
  check("no page errors", !s.errors.length, s.errors.join("; "));
  await s.context.close();

  // Late: the preset shows first, the painting joins at a later scene.
  s = await story(2, { delay: 9000, idea: "a slow painting of a peacock and a crow" });
  await s.page.waitForTimeout(400);
  check("scene 1 does not wait for a slow painting", !(await painted(s.page)) && s.wait < 9, `${s.wait}s`);
  await s.page.screenshot({ path: ".shots/visuals-preset-first.png" });
  await s.page.getByRole("region", { name: "Answer the question" }).waitFor({ timeout: 90_000 });
  await s.page.waitForTimeout(9000);
  await s.page.getByRole("region", { name: "Answer the question" }).locator("button[class*='min-h-']").first().click();
  await s.page.getByRole("button", { name: "Watch again" }).waitFor({ timeout: 90_000 });
  check("the late painting is introduced at a later scene", await painted(s.page));
  check("no page errors", !s.errors.length, s.errors.join("; "));
  await s.context.close();

  // Broken: the painter's reply is rejected and the story carries on.
  mock.state.brokenPaint = true;
  s = await story(3, { idea: "a broken painting of a peacock and a crow" });
  await finish(s.page);
  check("a rejected painting leaves the preset and the story finishes", !(await painted(s.page)) && !s.errors.length, s.errors.join("; "));
  await s.context.close();
} catch (e) {
  check("run", false, e.message.slice(0, 400));
} finally {
  await browser?.close();
  process.kill(-app.pid);
  mock.close();
}
console.log(failed ? `\n${failed} checks failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
