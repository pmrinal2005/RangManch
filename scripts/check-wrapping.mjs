// Caption wrapping for all eleven languages, measured in a real browser with the
// app's own wrap function and the self-hosted fonts. Uses the showcase texts.
//   PLAYWRIGHT=... node scripts/check-wrapping.mjs
import { readFileSync } from "node:fs";
import { transpile } from "./lib.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");

const FACES = { hi: "devanagari", mr: "devanagari", bn: "bengali", ta: "tamil", te: "telugu", gu: "gujarati", kn: "kannada", ml: "malayalam", pa: "gurmukhi", or: "oriya", en: "latin" };
const DIR = { latin: "urbanist" };
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<canvas></canvas>");
const source = transpile("src/lib/render/layout.ts");
let failed = 0;
for (const [lang, script] of Object.entries(FACES)) {
  const pkg = DIR[script] ?? `noto-sans-${script}`;
  const font = readFileSync(`node_modules/@fontsource-variable/${pkg}/files/${pkg}-${script}-wght-normal.woff2`).toString("base64");
  const lines = ["peacock", "elephant", "kite", "spill"].flatMap((s) => JSON.parse(readFileSync(`src/fixtures/text/${s}.json`, "utf8"))[lang]);
  const r = await page.evaluate(
    async ({ source, font, lines, lang }) => {
      const face = new FontFace(`f-${lang}`, `url(data:font/woff2;base64,${font})`, { weight: "400 800" });
      document.fonts.add(await face.load());
      const { wrapWords, splitGraphemes } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
      const ctx = document.querySelector("canvas").getContext("2d");
      const max = 360 - 360 * 0.16 - 28; // the caption's text width in stage units
      let overflow = 0;
      let lost = 0;
      let most = 0;
      for (const text of lines) {
        let size = 25;
        let rows;
        for (;;) {
          ctx.font = `600 ${size}px f-${lang}, sans-serif`;
          rows = wrapWords(text, max, (s) => ctx.measureText(s).width);
          if (rows.length <= 4 || size <= 19) break;
          size = Math.max(19, size - 2);
        }
        most = Math.max(most, rows.length);
        overflow += rows.filter((row) => ctx.measureText(row).width > max && splitGraphemes(row).length > 1).length;
        if (rows.join("").replace(/\s/g, "") !== text.replace(/\s/g, "")) lost++;
      }
      return { overflow, lost, most };
    },
    { source, font, lines, lang },
  );
  const ok = !r.overflow && !r.lost && r.most <= 5;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${lang}: ${lines.length} captions, longest ${r.most} rows, ${r.overflow} too wide, ${r.lost} with lost text`);
}
await browser.close();
process.exit(failed ? 1 : 0);
