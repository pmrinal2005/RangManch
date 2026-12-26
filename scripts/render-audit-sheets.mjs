// Contact sheets for human review, drawn by the app's own renderer in headless
// Chromium. Free: no API calls.
//   node scripts/render-audit-sheets.mjs        (PLAYWRIGHT may point at another install)
// Writes docs/live/*.png plus the blind key. With scripts/calibration/drawings.json
// present it shows the real calibration drawings; otherwise they are marked MISSING.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");

const OUT = "docs/live";
const DIR = "scripts/calibration";
const SEED = 20261226;
mkdirSync(OUT, { recursive: true });
const load = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);

const entry = `
export { prepareAsset } from "@/lib/render/sketch";
export { draw, drawAssetSquare } from "@/lib/render/draw";
export { drawWide } from "@/lib/render/poster";
export { stillTimeline } from "@/lib/state/timeline";
export { SHOWCASES } from "@/fixtures/showcases";
export { buildStory } from "@/fixtures/stories";
export { FIXTURE_ASSETS } from "@/fixtures/assets";`;
const bundle = execFileSync("node_modules/.bin/esbuild", ["--bundle", "--format=iife", "--global-name=rm", "--loader=ts", "--tsconfig=tsconfig.json", "--define:process.env.NODE_ENV=\"production\""], { input: entry, maxBuffer: 20_000_000 }).toString();

const subjects = load(`${DIR}/subjects.json`, []);
const drawings = load(`${DIR}/drawings.json`, []);
const scores = load(`${DIR}/results.json`, []);
const real = subjects.map((s) => ({ name: s.name, raw: drawings.find((d) => d.name === s.name)?.asset ?? null, broken: false }));
// Deliberately broken copies: without real negatives no threshold can be validated.
const broken = real
  .filter((t) => t.raw)
  .filter((_, i) => i % 3 === 0)
  .slice(0, 10)
  .map((t) => ({ name: t.name, broken: true, raw: { ...t.raw, face: undefined, parts: [t.raw.parts.reduce((a, b) => (a.shapes.length <= b.shapes.length ? a : b))] } }));

let seed = SEED;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed / 2147483648);
const tiles = [...real, ...broken];
for (let i = tiles.length - 1; i > 0; i--) {
  const j = Math.floor(random() * (i + 1));
  [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
}
tiles.forEach((t, i) => (t.no = i + 1));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.setContent(`<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#e9e6df;font:13px system-ui,sans-serif;color:#1d1d1d}#s{padding:16px;width:1368px}
.g{display:flex;flex-wrap:wrap;gap:10px}.c{background:#fff;border-radius:10px;padding:8px;width:204px}
.c canvas{width:204px;height:204px;display:block}.m{border:3px solid #c0392b;width:198px;height:198px;display:grid;place-items:center;text-align:center;color:#c0392b}
b{display:block;margin-top:4px}h2{margin:14px 0 8px}.row{display:flex;gap:8px;align-items:flex-start;margin-bottom:12px}
</style><div id="s"></div>`);
await page.addScriptTag({ content: bundle });

const sheet = async (file, fn, arg) => {
  await page.evaluate(() => (document.getElementById("s").innerHTML = ""));
  const out = await page.evaluate(fn, arg);
  await page.locator("#s").screenshot({ path: `${OUT}/${file}` });
  console.log(`wrote ${OUT}/${file}`);
  return out;
};

const calibration = ({ tiles, scores, labelled }) => {
  const palette = { primary: "#1F8A8C", secondary: "#F2A03D", accent: "#D9456F", sky: "#BFE3F2", ground: "#B98352", ink: "#2A1B3D", light: "#FFF8EA" };
  const grid = document.getElementById("s").appendChild(Object.assign(document.createElement("div"), { className: "g" }));
  const pngs = {};
  for (const t of tiles) {
    const box = grid.appendChild(Object.assign(document.createElement("div"), { className: "c" }));
    if (t.raw) {
      const canvas = box.appendChild(document.createElement("canvas"));
      canvas.width = canvas.height = 256;
      rm.drawAssetSquare(canvas.getContext("2d"), rm.prepareAsset(t.raw), palette, { background: "#ffffff" });
      pngs[t.no] = canvas.toDataURL("image/png");
    } else box.appendChild(Object.assign(document.createElement("div"), { className: "m", textContent: "MISSING: geometry not in git" }));
    const caption = box.appendChild(document.createElement("b"));
    caption.textContent = `#${t.no}`;
    if (labelled) {
      const s = scores.find((r) => r.name === t.name && Boolean(r.broken) === t.broken);
      caption.textContent += ` ${t.name}${t.broken ? " [BROKEN]" : ""}${["cat", "tractor"].includes(t.name) ? " [EXAMPLE]" : ""}`;
      box.appendChild(document.createElement("div")).textContent = s ? `pTarget ${s.pTarget.toFixed(3)} · top: ${s.top}` : "not scored";
    }
  }
  return pngs;
};
const pngs = await sheet("blind-calibration-sheet.png", calibration, { tiles, scores, labelled: false });
await sheet("labeled-calibration-sheet.png", calibration, { tiles, scores, labelled: true });
writeFileSync(`${DIR}/tiles.json`, JSON.stringify(tiles.filter((t) => t.raw).map((t) => ({ no: t.no, name: t.name, broken: t.broken, png: pngs[t.no] }))));
const key = tiles.map((t) => ({ no: t.no, name: t.name, source: !t.raw ? "missing" : t.broken ? "deliberately broken copy" : "generated drawing" }));
writeFileSync(`${OUT}/blind-calibration-key.json`, JSON.stringify({ seed: SEED, tiles: key }, null, 1));
writeFileSync(`${OUT}/blind-calibration-key.md`, `# Blind calibration key (seed ${SEED})\n\nGuess from blind-calibration-sheet.png BEFORE reading this.\n\n| # | Subject | Source |\n|---|---|---|\n${key.map((k) => `| ${k.no} | ${k.name} | ${k.source} |`).join("\n")}\n`);

await sheet("showcase-assets-sheet.png", () => {
  const grid = document.getElementById("s").appendChild(Object.assign(document.createElement("div"), { className: "g" }));
  for (const [id, asset] of Object.entries(rm.FIXTURE_ASSETS)) {
    const box = grid.appendChild(Object.assign(document.createElement("div"), { className: "c" }));
    const canvas = box.appendChild(document.createElement("canvas"));
    canvas.width = canvas.height = 256;
    const used = rm.SHOWCASES.filter((s) => s.assets.some((a) => a.id === id));
    rm.drawAssetSquare(canvas.getContext("2d"), rm.prepareAsset(asset), (used[0] ?? rm.SHOWCASES[0]).palette, { background: "#ffffff" });
    box.appendChild(document.createElement("b")).textContent = id;
    box.appendChild(document.createElement("div")).textContent = used.map((s) => `${s.slug}${s.type === "drill" ? " (drill)" : ""}`).join(", ") || "drill equipment library";
  }
});

await sheet("showcase-scenes-sheet.png", () => {
  const root = document.getElementById("s");
  for (const show of rm.SHOWCASES) {
    const { story, scenes } = rm.buildStory(show.id, "en");
    const assets = Object.fromEntries(show.assets.map((a) => [a.id, rm.prepareAsset(a)]));
    root.appendChild(document.createElement("h2")).textContent = story.title;
    const row = root.appendChild(Object.assign(document.createElement("div"), { className: "row" }));
    const frame = (label, width, height, cssWidth, paint) => {
      const box = row.appendChild(document.createElement("div"));
      const canvas = box.appendChild(document.createElement("canvas"));
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${cssWidth}px`;
      paint(canvas.getContext("2d"));
      box.appendChild(document.createElement("b")).textContent = label;
    };
    const { scene: posterId, view } = show.poster;
    frame("Poster", 640, 360, 300, (ctx) => rm.drawWide(ctx, story, assets, rm.stillTimeline(scenes[posterId] ?? Object.values(scenes)[0], story), 0, view));
    for (const [label, id] of [["Scene 1", "s1"], ["Question", "q"], ["Safe ending", "safe1"], ["Unsafe ending", "unsafe1"]]) {
      if (!scenes[id]) continue;
      frame(label, 360, 640, 250, (ctx) => {
        const tl = { ...rm.stillTimeline(scenes[id], story), captions: true, captionSize: 25 };
        rm.draw(ctx, story, assets, tl, 1200);
      });
    }
  }
});
await browser.close();
