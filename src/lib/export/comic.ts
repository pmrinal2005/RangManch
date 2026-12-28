/**
 * The finished story as a webtoon strip (one tall PNG) or a printable comic
 * (A4 pages in a PDF). Art comes from the stage renderer; words sit in a band
 * above each picture, so nothing ever covers a face.
 */
import type { Scene, Story } from "../contracts";
import { loadStageFont, stageFont } from "../fonts";
import { FRAMES } from "../format";
import { composePlaces } from "../render/compose";
import { draw } from "../render/draw";
import { LASTING, release } from "../render/lasting";
import { layoutText } from "../render/layout";
import { speakerOf } from "../story/cast";
import type { ComicData } from "../state/engine";
import type { Decision } from "../state/journey";
import { buildTimeline, PRESENT } from "../state/timeline";
import { LANGUAGE_NAMES, S } from "../strings";
import { pdf } from "./binary";

export type ComicFormat = "webtoon" | "print";

type Ctx = CanvasRenderingContext2D;
const INK = "#2a1b3d";
const PAPER = "#fff8ea";
const FRAME = FRAMES["4:3"];

const CHOICE: Record<string, string> = {
  en: "Your choice",
  hi: "आपका चुनाव",
  bn: "আপনার পছন্দ",
  ta: "உங்கள் தேர்வு",
  te: "మీ ఎంపిక",
  mr: "तुमची निवड",
  gu: "તમારી પસંદગી",
  kn: "ನಿಮ್ಮ ಆಯ್ಕೆ",
  ml: "നിങ്ങളുടെ തിരഞ്ഞെടുപ്പ്",
  pa: "ਤੁਹਾਡੀ ਚੋਣ",
  or: "ଆପଣଙ୍କ ପସନ୍ଦ",
};

function canvas(width: number, height: number) {
  const el = document.createElement("canvas");
  el.width = Math.round(width);
  el.height = Math.round(height);
  const ctx = el.getContext("2d", LASTING);
  if (!ctx) throw new Error("no canvas");
  return { el, ctx };
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, lw = 3) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/** One panel at a width of 1000 units: ribbon, words, then the picture. */
function panel(story: Story, scene: Scene, assets: ComicData["assets"], width: number, turn?: Decision, question = false): HTMLCanvasElement {
  const font = stageFont(story.language);
  const W = 1000;
  const k = width / W;
  const size = 34;
  const measure = canvas(10, 10).ctx;
  const artH = (W * FRAME.h) / FRAME.w;
  const places = composePlaces(scene.place, story, assets, FRAME);

  const lines = (question ? [{ who: story.question.asker, text: story.question.text }] : scene.lines).map((line) => {
    const voice = speakerOf(story, line.who);
    const face = `${voice.narrator ? 500 : 600} ${size}px ${font}`;
    const block = layoutText(measure, line.text, face, size, voice.narrator ? 880 : 680, 1.55);
    const place = places.find((p) => p.ref === line.who);
    // Where the speaker stands in the picture, so the tail can point at them.
    const headX = place ? ((place.x - 180 + FRAME.w / 2) / FRAME.w) * W : W / 2;
    const w = voice.narrator ? W - 60 : Math.max(280, block.width + 60);
    const x = voice.narrator ? 30 : Math.max(30, Math.min(W - 30 - w, headX - w / 2));
    return { voice, face, block, x, w, headX, h: block.height + 36 };
  });

  const ribbonText = turn ? `✦ ${turn.player ? `${turn.player} · ` : ""}${CHOICE[turn.lang] ?? CHOICE.en}: ${turn.label}` : "";
  const ribbonFace = `700 30px ${turn ? stageFont(turn.lang) : font}`;
  const ribbon = turn ? layoutText(measure, ribbonText, ribbonFace, 30, 900, 1.5) : null;
  const ribbonH = ribbon ? ribbon.height + 30 : 0;
  const wordsH = lines.reduce((n, l) => n + l.h + 52, 0) + 14;
  const height = ribbonH + wordsH + artH;

  const { el, ctx } = canvas(width, height * k);
  // The picture is drawn alone first: draw() sets its own transform.
  const art = canvas(width, artH * k);
  const arrivals = Object.fromEntries(story.entities.map((e) => [e.assetId, PRESENT]));
  const timeline = { ...buildTimeline(scene, story, {}, { font, arrivals, reduced: true, captions: false }), frame: FRAME };
  draw(art.ctx, story, assets, timeline, timeline.durationMs / 2);

  ctx.scale(k, k);
  ctx.fillStyle = "#fbe9cc";
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  if (ribbon) {
    box(ctx, 0, 0, W, ribbonH, 0, "#ff8a3d");
    ctx.fillStyle = "#1b0f06";
    ctx.font = ribbonFace;
    ribbon.lines.forEach((l, i) => ctx.fillText(l, W / 2, 15 + ribbon.lineHeight * (i + 0.5)));
  }
  ctx.drawImage(art.el, 0, ribbonH + wordsH, W, artH);
  release(art.el);
  let y = ribbonH + 40;
  lines.forEach((l, i) => {
    if (l.voice.narrator) box(ctx, l.x, y, l.w, l.h, 8, "#ffe9a8", INK);
    else {
      // Only the last bubble gets a tail, so tails never cross other words.
      if (i === lines.length - 1) {
        const tx = Math.max(l.x + 40, Math.min(l.x + l.w - 40, l.headX));
        ctx.beginPath();
        ctx.moveTo(tx - 16, y + l.h - 2);
        ctx.lineTo(tx, y + l.h + 34);
        ctx.lineTo(tx + 16, y + l.h - 2);
        ctx.fillStyle = PAPER;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      box(ctx, l.x, y, l.w, l.h, 28, PAPER, INK);
    }
    ctx.font = `700 24px ${font}`;
    const tag = ctx.measureText(l.voice.name).width + 32;
    box(ctx, l.x + 22, y - 24, tag, 42, 21, l.voice.color);
    ctx.fillStyle = PAPER;
    ctx.fillText(l.voice.name, l.x + 22 + tag / 2, y - 3);
    ctx.fillStyle = INK;
    ctx.font = l.face;
    l.block.lines.forEach((t, n) => ctx.fillText(t, l.x + l.w / 2, y + 20 + l.block.lineHeight * (n + 0.5)));
    y += l.h + 52;
  });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, height - 8);
  return el;
}

function banner(data: ComicData, width: number): HTMLCanvasElement {
  const first = data.chapters[0].story;
  const font = stageFont(first.language);
  const k = width / 1000;
  const title = layoutText(canvas(10, 10).ctx, data.title, `800 58px ${font}`, 58, 900, 1.45);
  const languages = [...new Set(data.chapters.map((c) => c.story.language))].map((l) => LANGUAGE_NAMES[l].native).join(" + ");
  const badge = [data.mode === "drill" ? "Safety Drill" : "Creative Story", languages, data.coop ? data.coop.players.map((p) => p.name).join(" & ") : ""].filter(Boolean).join("  ·  ");
  const height = title.height + 140;
  const { el, ctx } = canvas(width, height * k);
  ctx.scale(k, k);
  box(ctx, 0, 0, 1000, height, 0, "#241a2b");
  ctx.fillStyle = "#ff8a3d";
  ctx.fillRect(0, height - 10, 1000, 10);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff3df";
  ctx.font = `800 58px ${font}`;
  title.lines.forEach((l, i) => ctx.fillText(l, 500, 30 + title.lineHeight * (i + 0.5)));
  ctx.fillStyle = "#ffc27d";
  ctx.font = `600 28px ${font}, ${stageFont(data.chapters[data.chapters.length - 1].story.language)}`;
  ctx.fillText(badge, 500, height - 62, 940);
  return el;
}

function footer(data: ComicData, width: number): HTMLCanvasElement {
  const k = width / 1000;
  const drill = data.mode === "drill";
  const height = drill ? 120 : 80;
  const { el, ctx } = canvas(width, height * k);
  ctx.scale(k, k);
  box(ctx, 0, 0, 1000, height, 0, "#241a2b");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e6d6cf";
  ctx.font = "600 26px sans-serif";
  ctx.fillText("Made with Rangmanch ✦", 500, 40);
  if (drill) ctx.fillText(S.drill.label, 500, 82);
  return el;
}

const toBlob = (el: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob>((resolve, reject) => el.toBlob((b) => (b ? resolve(b) : reject(new Error("could not encode"))), type, quality));

const breathe = () => new Promise((r) => setTimeout(r, 0));

export async function buildComic(data: ComicData, format: ComicFormat, progress: (done: number, total: number) => void): Promise<{ blob: Blob; preview: Blob; name: string }> {
  await Promise.all(data.chapters.map((c) => loadStageFont(c.story.language, data.title + c.story.question.text + c.scenes.flatMap((s) => s.lines.map((l) => l.text)).join(""))));
  const jobs: { story: Story; scene: Scene; turn?: Decision; question: boolean }[] = [];
  let pending: Decision | undefined;
  for (const chapter of data.chapters) {
    for (const scene of chapter.scenes) {
      const question = scene.slot === "question";
      // The turning point is marked on the first panel after the fork.
      jobs.push({ story: chapter.story, scene, question, turn: question ? undefined : pending });
      if (!question) pending = undefined;
      else pending = chapter.turn;
    }
  }
  const width = format === "webtoon" ? 1080 : 560;
  const panels: HTMLCanvasElement[] = [];
  // Every canvas made here is handed back at the end, finished or abandoned.
  const scratch: HTMLCanvasElement[] = [];
  const keep = (el: HTMLCanvasElement) => (scratch.push(el), el);
  try {
    for (const [i, j] of jobs.entries()) {
      progress(i, jobs.length);
      await breathe();
      panels.push(keep(panel(j.story, j.scene, data.assets, width, j.turn, j.question)));
    }
    progress(jobs.length, jobs.length);
    const slug = data.title.replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 60) || "story";

    if (format === "webtoon") {
      const parts = [keep(banner(data, width)), ...panels, keep(footer(data, width))];
      const gap = 26;
      const height = parts.reduce((n, p) => n + p.height + gap, -gap);
      // Phones refuse very large canvases, so a long strip is scaled to fit.
      const k = Math.min(1, Math.sqrt(15_000_000 / (width * height)), 30_000 / height);
      const { el, ctx } = canvas(width * k, height * k);
      keep(el);
      ctx.scale(k, k);
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, width, height);
      let y = 0;
      for (const p of parts) {
        ctx.drawImage(p, 0, y);
        y += p.height + gap;
      }
      const blob = await toBlob(el, "image/png");
      return { blob, preview: blob, name: `${slug}-webtoon.png` };
    }

    // A4 at 150 dpi, two panels across.
    const PW = 1240;
    const PH = 1754;
    const M = 40;
    const pages: HTMLCanvasElement[] = [];
    let page: ReturnType<typeof canvas>;
    let y = 0;
    const open = () => {
      page = canvas(PW, PH);
      page.ctx.fillStyle = PAPER;
      page.ctx.fillRect(0, 0, PW, PH);
      pages.push(keep(page.el));
      y = M;
    };
    open();
    const head = keep(banner(data, PW - M * 2));
    page!.ctx.drawImage(head, M, y);
    y += head.height + M;
    const foot = keep(footer(data, PW - M * 2));
    const bottom = PH - M - foot.height - 16;
    for (let i = 0; i < panels.length; i += 2) {
      const row = panels.slice(i, i + 2);
      const tall = Math.max(...row.map((p) => p.height));
      if (y + tall > bottom && y > M) open();
      const k = Math.min(1, (bottom - y) / tall);
      row.forEach((p, n) => page.ctx.drawImage(p, M + n * (width + M), y, p.width * k, p.height * k));
      y += tall * k + M;
    }
    for (const p of pages) p.getContext("2d")!.drawImage(foot, M, PH - M - foot.height);
    const jpegs = await Promise.all(pages.map(async (p) => ({ jpeg: new Uint8Array(await (await toBlob(p, "image/jpeg", 0.92)).arrayBuffer()), width: p.width, height: p.height })));
    return { blob: pdf(jpegs, data.title), preview: await toBlob(pages[0], "image/jpeg", 0.85), name: `${slug}-comic.pdf` };
  } finally {
    release(...scratch);
  }
}
