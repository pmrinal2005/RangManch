/** Everything that needs a canvas: scene pictures, PDF pages, voices and the offline HTML book. */
import { EXPORT_SIZE, FRAMES, ratioOf } from "../format";
import { draw } from "../render/draw";
import { LASTING, release } from "../render/lasting";
import { layoutText, roundRect, wrapWords } from "../render/layout";
import { loadStageFont, stageFont } from "../fonts";
import { stillTimeline } from "../state/timeline";
import { base64, pdf, wav } from "./binary";
import type { Cue, ExportDoc, Part } from "./model";

export function canvasOf(width: number, height: number, settings?: CanvasRenderingContext2DSettings) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", settings);
  if (!ctx) throw new Error("no canvas");
  return { canvas, ctx };
}

export async function jpegOf(canvas: HTMLCanvasElement, quality = 0.9): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  if (!blob) throw new Error("could not encode picture");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Fonts first, or the canvas silently falls back and the script may not render. */
export async function loadFonts(doc: ExportDoc): Promise<void> {
  const all = [doc.title, doc.brief, ...doc.cast, ...Object.values(doc.headings), ...doc.parts.flatMap((p) => p.cues.map((c) => c.text))].join(" ");
  await loadStageFont(doc.language, all);
}

/** One scene, finished and without captions. */
export function stillOf(doc: ExportDoc, part: Part, width = EXPORT_SIZE[doc.aspect].w): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(width, Math.round(width / ratioOf(doc.aspect)), LASTING);
  const timeline = { ...stillTimeline(part.scene, doc.story), lang: doc.language, frame: FRAMES[doc.aspect], question: part.timeline.question, tone: part.timeline.tone };
  draw(ctx, doc.story, doc.assets, timeline, 600);
  return canvas;
}

/** The parts that have a picture of their own. The choice is text over the question. */
export const pictured = (doc: ExportDoc) => doc.parts.filter((p) => p.id !== "choice");

/** The chosen direction, drawn over the question scene in the video. */
export function drawChoice(ctx: CanvasRenderingContext2D, doc: ExportDoc, choice = doc.choice) {
  const { w: W, h: H } = FRAMES[doc.aspect];
  const k = ctx.canvas.width / W;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = "rgba(8,5,14,0.55)";
  ctx.fillRect(0, 0, W, H);
  const font = `700 26px ${stageFont(doc.language)}`;
  const block = layoutText(ctx, choice, font, 26, Math.min(560, W - 88));
  const height = block.height + 78;
  const top = (H - height) / 2;
  roundRect(ctx, 24, top, W - 48, height, 22);
  ctx.fillStyle = doc.story.palette.light;
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = doc.story.palette.ink;
  ctx.font = `600 15px ${stageFont(doc.language)}`;
  ctx.fillText(doc.headings.choice, W / 2, top + 30);
  ctx.font = font;
  block.lines.forEach((l, i) => ctx.fillText(l, W / 2, top + 54 + block.lineHeight * (i + 0.5)));
}

/* ---------- PDF ---------- */

const PAGE = { w: 1240, h: 1754, margin: 96 };

export async function toPdf(doc: ExportDoc): Promise<Blob> {
  await loadFonts(doc);
  const font = stageFont(doc.language);
  const pages: { jpeg: Uint8Array; width: number; height: number }[] = [];
  const { canvas, ctx } = canvasOf(PAGE.w, PAGE.h, LASTING);
  const wide = PAGE.w - PAGE.margin * 2;
  let y = 0;
  const clear = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fffdf9";
    ctx.fillRect(0, 0, PAGE.w, PAGE.h);
    y = PAGE.margin;
  };
  const flush = async () => {
    pages.push({ jpeg: await jpegOf(canvas, 0.9), width: PAGE.w, height: PAGE.h });
    clear();
  };
  const room = async (height: number) => {
    if (y + height > PAGE.h - PAGE.margin && y > PAGE.margin) await flush();
  };
  const write = async (text: string, size: number, opts: { weight?: number; color?: string; after?: number; center?: boolean } = {}) => {
    const face = `${opts.weight ?? 500} ${size}px ${font}`;
    ctx.font = face;
    for (const line of wrapWords(text, wide, (s) => ctx.measureText(s).width)) {
      await room(size * 1.65);
      ctx.font = face;
      ctx.fillStyle = opts.color ?? "#1c1917";
      ctx.textBaseline = "middle";
      ctx.textAlign = opts.center ? "center" : "left";
      ctx.fillText(line, opts.center ? PAGE.w / 2 : PAGE.margin, y + size * 0.82);
      y += size * 1.65;
    }
    y += opts.after ?? 0;
  };
  const picture = async (part: Part, width: number) => {
    const still = stillOf(doc, part);
    const height = width / ratioOf(doc.aspect);
    await room(height + 24);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const x = (PAGE.w - width) / 2;
    ctx.save();
    roundRect(ctx, x, y, width, height, 24);
    ctx.clip();
    ctx.drawImage(still, x, y, width, height);
    ctx.restore();
    release(still);
    y += height + 32;
  };

  clear();
  await write(doc.title, 60, { weight: 800, center: true, after: 8 });
  await write(doc.brief, 30, { color: "#57534e", center: true, after: 16 });
  await write(`${doc.headings.language}: ${doc.languageName}`, 26, { center: true });
  await write(`${doc.headings.cast}: ${doc.cast.join(", ")}`, 26, { center: true, after: 24 });
  if (doc.notice) await write(doc.notice, 26, { weight: 700, center: true, after: 16 });
  const cover = doc.parts[0];
  await picture(cover, Math.min(ratioOf(doc.aspect) >= 1 ? wide : 560, (PAGE.h - PAGE.margin - y - 40) * ratioOf(doc.aspect)));
  await flush();

  for (const section of doc.sections) {
    const first = section.parts[0];
    // A heading never sits alone at the foot of a page.
    const size = ratioOf(doc.aspect) >= 1 ? 800 : 480;
    await room(first.id === "choice" || first.id === "scene-1" ? 220 : Math.min(1000, size / ratioOf(doc.aspect) + 180));
    await write(section.heading, 40, { weight: 800, color: "#c2410c", after: 12 });
    for (const part of section.parts) {
      if (part.id !== "choice") await picture(part, size);
      for (const cue of part.cues) {
        const text = cue.speaker ? `${cue.speaker}: ${cue.text}` : cue.text;
        await write(text, 32, { weight: part.id === "choice" ? 800 : 500, after: 14 });
      }
      y += 20;
    }
  }
  if (y > PAGE.margin) await flush();
  release(canvas);
  return pdf(pages, doc.title);
}

/* ---------- voices ---------- */

export function voiceFile(cue: Cue): { data: Uint8Array; ext: string; mime: string } | null {
  const clip = cue.clip;
  if (!clip) return null;
  if (clip.data) {
    const data = new Uint8Array(clip.data);
    const tag = String.fromCharCode(...data.subarray(0, 4));
    if (tag === "RIFF") return { data, ext: "wav", mime: "audio/wav" };
    if (tag.startsWith("ID3") || (data[0] === 0xff && (data[1] & 0xe0) === 0xe0)) return { data, ext: "mp3", mime: "audio/mpeg" };
  }
  return { data: wav(clip.buffer), ext: "wav", mime: "audio/wav" };
}

/* ---------- offline HTML ---------- */

/** The page's own font files, inlined, so the book reads the same on a machine without them. */
async function fontFaces(doc: ExportDoc): Promise<{ css: string; stack: string }> {
  const families = stageFont(doc.language)
    .split(",")
    .map((f) => f.trim().replace(/^["']|["']$/g, ""));
  const found: { family: string; url: string; range: string }[] = [];
  const walk = (rules: CSSRuleList, base: string) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) {
        const family = rule.style.getPropertyValue("font-family").replace(/^["']|["']$/g, "");
        const url = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"))?.[1];
        if (url && families.includes(family)) found.push({ family, url: new URL(url, base).href, range: rule.style.getPropertyValue("unicode-range") });
      } else if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules, base);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      walk(sheet.cssRules, sheet.href ?? location.href);
    } catch {
      // A stylesheet from another origin, added by an extension. Not ours.
    }
  }
  const faces = await Promise.all(
    found.map(async (f) => {
      const res = await fetch(f.url);
      if (!res.ok) throw new Error("font did not load");
      const data = base64(new Uint8Array(await res.arrayBuffer()));
      const name = families.indexOf(f.family);
      return `@font-face{font-family:'rm${name}';font-weight:400 800;src:url(data:font/woff2;base64,${data}) format('woff2');${f.range ? `unicode-range:${f.range};` : ""}}`;
    }),
  );
  return { css: faces.join("\n"), stack: [...families.map((_, i) => `'rm${i}'`), "system-ui", "sans-serif"].join(",") };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function toHtml(doc: ExportDoc): Promise<string> {
  await loadFonts(doc);
  const fonts = await fontFaces(doc);
  const sections = doc.sections.map((section) => {
    const parts = section.parts.map((part) => {
      let picture = "";
      if (part.id !== "choice") {
        const still = stillOf(doc, part, ratioOf(doc.aspect) >= 1 ? 960 : 540);
        picture = `<img alt="${esc(section.heading)}" src="${still.toDataURL("image/jpeg", 0.86)}">`;
        release(still);
      }
      const lines = part.cues.map((cue) => {
        const voice = voiceFile(cue);
        const audio = voice ? `<audio controls preload="none" src="data:${voice.mime};base64,${base64(voice.data)}"></audio>` : "";
        return `<p${part.id === "choice" ? ' class="choice"' : ""}>${cue.speaker ? `<b>${esc(cue.speaker)}:</b> ` : ""}${esc(cue.text)}</p>${audio}`;
      });
      return `<div class="part">${picture}<div>${lines.join("")}</div></div>`;
    });
    return `<section><h2>${esc(section.heading)}</h2>${parts.join("")}</section>`;
  });
  return `<!doctype html>
<html lang="${doc.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.title)}</title>
<style>
${fonts.css}
body{margin:0 auto;max-width:760px;padding:24px 16px 64px;background:#faf6f0;color:#1c1917;font:18px/1.7 ${fonts.stack}}
h1{font-size:34px;line-height:1.35;margin:0 0 8px}h2{color:#c2410c;font-size:22px;margin:0 0 12px}
section{background:#fff;border:1px solid #e7e0d6;border-radius:16px;padding:20px;margin-top:16px}
.part{display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start}.part+.part{margin-top:20px}
.part img{width:${ratioOf(doc.aspect) >= 1 ? 360 : 220}px;max-width:100%;border-radius:14px}.part>div{flex:1;min-width:240px}
p{margin:0 0 8px}audio{display:block;width:100%;max-width:320px;height:36px;margin-bottom:14px}
.choice{font-weight:800;border-left:5px solid #f97316;padding-left:12px}.muted{color:#57534e}
button{font:inherit;font-weight:700;border:0;border-radius:12px;background:#f97316;color:#1c1917;padding:8px 20px;cursor:pointer}
@media print{audio,button{display:none}section{break-inside:avoid}}
</style>
</head>
<body>
<header>
<h1>${esc(doc.title)}</h1>
<p class="muted">${esc(doc.brief)}</p>
<p class="muted">${esc(doc.headings.language)}: ${esc(doc.languageName)}<br>${esc(doc.headings.cast)}: ${esc(doc.cast.join(", "))}</p>
${doc.notice ? `<p><b>${esc(doc.notice)}</b></p>` : ""}
<button type="button" id="all" hidden aria-label="Play or pause the whole story">▶ ❚❚</button>
</header>
${sections.join("\n")}
<script>
(function(){
var a=[].slice.call(document.querySelectorAll("audio")),b=document.getElementById("all"),i=0,on=false;
if(!a.length)return;b.hidden=false;
a.forEach(function(el,n){
el.addEventListener("play",function(){i=n;a.forEach(function(o){if(o!==el)o.pause()})});
el.addEventListener("ended",function(){if(on&&a[n+1]){a[n+1].currentTime=0;a[n+1].play();a[n+1].scrollIntoView({block:"center"})}else{on=false;i=0}})});
b.addEventListener("click",function(){if(on){on=false;a[i].pause()}else{on=true;a[i].play()}});
})();
</script>
</body>
</html>
`;
}
