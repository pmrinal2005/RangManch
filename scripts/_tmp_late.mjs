// A repaired drawing that lands while Scene 1 is playing must wait for Scene 2.
// Built app + mock Sarvam + real browser; free. Clef and Scene 2's voice are held
// back by the test so there is no race. Run `npm run build` first.
//   node scripts/verify-late-repair.mjs        (PLAYWRIGHT may point at another install)
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { startMock } from "./mock-sarvam.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");

const PG = process.env.VERIFY_PG || "postgresql://postgres:postgres@127.0.0.1:5432";
const psql = (db, q) => execFileSync("psql", [`${PG}/${db}`, "-tAc", q], { stdio: "pipe" });
psql("postgres", "drop database if exists rm_verify with (force)");
psql("postgres", "create database rm_verify");
const mock = await startMock(4497);
const app = spawn("node_modules/.bin/next", ["start", "-p", "3131"], {
  env: { ...process.env, SARVAM_BASE_URL: "http://127.0.0.1:4497", SARVAM_API_KEY: "mock-key-0000000", DATABASE_URL: `${PG}/rm_verify` },
  stdio: "ignore",
  detached: true,
});
const BASE = "http://127.0.0.1:3131";
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && extra ? ` -> ${extra}` : ""}`);
};
const gate = () => {
  let open;
  const wait = new Promise((r) => (open = r));
  return { wait, open };
};
mkdirSync(".shots", { recursive: true });
let browser;
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(BASE).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const clef = gate();
  const voice = gate();
  let repaired = false;
  await page.route("**/api/clef-check", async (route) => {
    await clef.wait;
    await route.continue();
  });
  await page.route("**/api/tts", async (route) => {
    if (String(route.request().postDataJSON()?.lineId).startsWith("s2")) await voice.wait;
    await route.continue();
  });
  page.on("response", (r) => {
    if (r.url().includes("/api/asset") && r.request().postDataJSON()?.repair) repaired = r.ok();
  });
  await page.goto(BASE + "/studio");
  await page.getByRole("button", { name: "Skip" }).click({ timeout: 3000 }).catch(() => {});
  await page.getByRole("tab", { name: "Type" }).click();
  await page.locator("#idea").fill("a peacock and a crow fix a cart");
  await page.getByRole("button", { name: "Create story" }).or(page.getByRole("button", { name: "Create" })).first().click();
  await page.getByRole("button", { name: "Start story" }).click();
  const playing = (n) => page.locator(`[aria-label="Scene ${n}: Playing"]`).first().waitFor({ state: "attached", timeout: 40_000 });
  await playing(1);
  check("Scene 1 plays while the blind test is still running", true);
  const chip = page.locator("li", { hasText: /peacock/i }).locator("canvas").first();
  await chip.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  // The fill colour, not a byte comparison: a redraw may shift anti-aliasing.
  const pixels = () => chip.evaluate((c) => c.getContext("2d").getImageData(Math.round(c.width / 2), Math.round(c.height * 0.6), 1, 1).data.join(","));
  const before = await pixels();
  console.log("  fill before", before);
  clef.open();
  for (let i = 0; i < 100 && !repaired; i++) await page.waitForTimeout(100);
  check("a failed blind test is followed by one repair request", repaired);
  await page.waitForTimeout(800);
  await page.screenshot({ path: ".shots/late-repair-held.png" });
  console.log("  fill held", await pixels());
  check("Scene 1 keeps the old drawing after the repair lands", (await pixels()) === before);
  voice.open();
  await playing(2);
  await page.waitForTimeout(800);
  await page.screenshot({ path: ".shots/late-repair-applied.png" });
  console.log("  fill applied", await pixels());
  check("Scene 2 shows the repaired drawing", (await pixels()) !== before);
} catch (e) {
  check("run", false, e.message.slice(0, 300));
} finally {
  await browser?.close();
  process.kill(-app.pid);
  mock.close();
}
console.log(failed ? `\n${failed} checks failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
