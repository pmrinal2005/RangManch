// Every showcase with the network off: both endings and all eleven languages.
// Needs a built app running and Playwright (not a project dependency):
//   npm i --no-save playwright && npx playwright install chromium
//   node scripts/verify-ui.mjs http://127.0.0.1:3000
// PLAYWRIGHT may point at another install's index.mjs.
import { mkdirSync } from "node:fs";
import { passSetup } from "./lib-ui.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");

const base = process.argv[2] || "http://127.0.0.1:3000";
const SLUGS = ["peacock-mechanic", "umbrella-elephant", "kite-and-crow", "spill-in-bay-four"];
const LANGS = ["हिन्दी", "বাংলা", "தமிழ்", "తెలుగు", "मराठी", "ગુજરાતી", "ಕನ್ನಡ", "മലയാളം", "ਪੰਜਾਬੀ", "ଓଡ଼ିଆ", "English"];
mkdirSync(".shots", { recursive: true });
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
let failed = 0;

for (const slug of SLUGS) {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  let api = 0;
  let counting = false;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => counting && new URL(r.url()).pathname.startsWith("/api/") && api++);
  try {
    await page.goto(base + "/studio", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Skip" }).click({ timeout: 3000 }).catch(() => {});
    // Showcase pages, voices and fonts are fetched ahead in the first seconds.
    await page.waitForTimeout(6000);
    await context.setOffline(true);
    counting = true;
    // The gallery card (it shows a running time); the hero carousel has off-screen links too.
    await page.locator(`a[href="/showcase/${slug}"]`).filter({ hasText: /\d:\d\d/ }).first().click();
    await passSetup(page);
    const dock = page.getByRole("region", { name: "Answer the question" });
    for (const pick of [0, 1]) {
      await dock.waitFor({ timeout: 120_000 });
      if (!pick) await page.screenshot({ path: `.shots/offline-${slug}-question.png` });
      await dock.locator("button[class*='min-h-']").nth(pick).click();
      const again = page.getByRole("button", { name: "Watch again" });
      await again.waitFor({ timeout: 90_000 });
      if (!pick) await again.click();
    }
    for (const lang of LANGS) {
      await page.locator("header button:has(svg.lucide-languages)").first().click();
      await page.getByRole("group", { name: "Story language" }).getByRole("button", { name: lang }).click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `.shots/offline-${slug}-${lang}.png` });
    }
    const problem = errors.length ? errors.join("; ") : api ? `${api} API request(s)` : "";
    if (problem) failed++;
    console.log(`${problem ? "FAIL" : "PASS"} ${slug}: question, both endings, ${LANGS.length} languages, offline${problem ? ` -> ${problem}` : ", 0 API calls"}`);
  } catch (e) {
    failed++;
    await page.screenshot({ path: `.shots/offline-${slug}-fail.png` }).catch(() => {});
    console.log(`FAIL ${slug}: ${String(e.message).split("\n")[0]} ${errors.join("; ")}`);
  }
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
