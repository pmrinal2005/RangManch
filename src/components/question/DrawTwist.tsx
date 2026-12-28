"use client";
import { Eraser, Mic, Square, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { keepPainted, LASTING } from "@/lib/render/lasting";
import { engine, useApp } from "@/lib/state/engine";
import { DOODLE_COLORS, DOODLE_WIDTHS, erase, strokesToAsset, type Stroke } from "@/lib/story/doodle";
import { WORDS } from "@/lib/story/words";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";

const SIZE = 360;

function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[], halo: boolean) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const layer of halo ? [true, false] : [false]) {
    for (const s of strokes) {
      ctx.strokeStyle = layer ? "#FFF8EA" : s.color;
      ctx.lineWidth = s.width + (layer ? 6 : 0);
      ctx.beginPath();
      ctx.moveTo(s.points[0][0], s.points[0][1]);
      for (const p of s.points.length > 1 ? s.points.slice(1) : s.points) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
  }
}

/** A small, friendly sketch pad laid over a faded picture of the stage. */
export function DrawTwist({ onClose }: { onClose: () => void }) {
  const { story, language, chapter } = useApp();
  const lang = language ?? "en";
  const canvas = useRef<HTMLCanvasElement>(null);
  const [backdrop] = useState(() => {
    try {
      return document.querySelector<HTMLCanvasElement>(".stage-box canvas")?.toDataURL("image/jpeg", 0.6) ?? null;
    } catch {
      return null;
    }
  });
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [history, setHistory] = useState<Stroke[][]>([]);
  const [color, setColor] = useState(DOODLE_COLORS[1]);
  const [width, setWidth] = useState(DOODLE_WIDTHS[1]);
  const [rubbing, setRubbing] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const drawing = useRef(false);

  const who = story?.entities.find((e) => e.id === story.question.asker)?.nameLocal ?? "";
  const cue = WORDS[lang].cues[chapter % 3](who);
  const listen = engine.canTwist;

  const rec = useRecorder({
    audio: (audio) =>
      void engine.hearTwist(audio).then((heard) => {
        rec.reset();
        if (heard) setName(heard.replace(/[.।!?]+$/, "").slice(0, 40));
        else setNote("I didn't catch the name. Type it, or leave it empty.");
      }),
    empty: () => setNote("I didn't hear anything."),
    denied: () => setNote("The microphone is off. Type the name instead."),
  });
  useEffect(() => {
    engine.hush(rec.state === "recording");
    return () => engine.hush(false);
  }, [rec.state]);

  const redraw = useCallback((list: Stroke[]) => {
    const ctx = canvas.current?.getContext("2d", LASTING);
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    paint(ctx, list, true);
  }, []);
  // The canvas mounts with the dialog, one frame after this component.
  useEffect(() => {
    let stop: (() => void) | undefined;
    const id = requestAnimationFrame(() => {
      redraw(strokes);
      if (canvas.current) stop = keepPainted(canvas.current, () => redraw(strokes));
    });
    return () => {
      cancelAnimationFrame(id);
      stop?.();
    };
  }, [strokes, redraw]);

  const at = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(SIZE, n));
    return [clamp(((e.clientX - r.left) / r.width) * SIZE), clamp(((e.clientY - r.top) / r.height) * SIZE)];
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (sending) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    setNote(null);
    const p = at(e);
    setHistory((h) => [...h.slice(-40), strokes]);
    setStrokes(rubbing ? erase(strokes, p[0], p[1], width) : [...strokes, { color, width, points: [p] }]);
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const p = at(e);
    setStrokes((list) => {
      if (rubbing) return erase(list, p[0], p[1], width);
      const last = list[list.length - 1];
      const tail = last.points[last.points.length - 1];
      if (Math.hypot(p[0] - tail[0], p[1] - tail[1]) < 2) return list;
      return [...list.slice(0, -1), { ...last, points: [...last.points, p] }];
    });
  };
  const up = () => {
    drawing.current = false;
  };

  const done = async () => {
    const sketch = strokesToAsset("doodle", name.trim(), strokes);
    if (!sketch) return setNote("The page is still empty. Sketch something, or tap Skip.");
    setSending(true);
    setNote(null);
    let label = name.trim();
    // Clef has a go at naming an unlabelled doodle.
    if (!label && canvas.current) {
      const small = document.createElement("canvas");
      small.width = small.height = 256;
      const ctx = small.getContext("2d", LASTING);
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 256, 256);
        ctx.scale(256 / SIZE, 256 / SIZE);
        paint(ctx, strokes, false);
        const png = await new Promise<Blob | null>((r) => small.toBlob(r, "image/png"));
        if (png) label = await engine.guessDrawing(png);
      }
    }
    const result = await engine.submitTwist({ sketch, name: label });
    setSending(false);
    if (result === "ok" || result === "local") onClose();
    else setNote(result === "unsuitable" ? "Let's keep it friendly. Try another drawing or name." : "That didn't go through. Your drawing is still here.");
  };

  const tool = "press grid size-11 shrink-0 place-items-center rounded-full border-2";
  return (
    <Dialog
      open
      keepOpen
      onOpenChange={(open) => !open && !sending && onClose()}
      title="Draw a twist"
      description={cue}
      footer={
        <>
          <Button look="quiet" disabled={sending} onClick={onClose}>
            Skip
          </Button>
          <Button look="primary" disabled={sending} onClick={() => void done()}>
            {sending ? "Bringing it to life…" : "Done"}
          </Button>
        </>
      }
    >
      <div className="grid justify-items-center gap-3">
        <div className="relative aspect-square w-full max-w-[min(360px,42dvh)] overflow-hidden rounded-stage border-2 border-line-strong bg-[#fbe3b5]">
          {/* eslint-disable-next-line @next/next/no-img-element -- a snapshot of our own canvas */}
          {backdrop && <img src={backdrop} alt="" className="absolute inset-0 size-full object-cover opacity-35" />}
          <canvas
            ref={canvas}
            width={SIZE * 2}
            height={SIZE * 2}
            role="img"
            aria-label={`Drawing area. ${cue}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="absolute inset-0 size-full cursor-crosshair touch-none"
          />
        </div>
        <div role="group" aria-label="Colours" className="flex flex-wrap justify-center gap-1.5">
          {DOODLE_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${i + 1}`}
              aria-pressed={!rubbing && color === c}
              onClick={() => {
                setColor(c);
                setRubbing(false);
              }}
              className={cx("press size-9 rounded-full border-2", !rubbing && color === c ? "border-focus ring-2 ring-focus" : "border-line-strong")}
              style={{ background: c }}
            />
          ))}
        </div>
        <div role="group" aria-label="Tools" className="flex flex-wrap items-center justify-center gap-1.5">
          {DOODLE_WIDTHS.map((w, i) => (
            <button key={w} type="button" aria-label={`Brush size ${i + 1}`} aria-pressed={width === w} onClick={() => setWidth(w)} className={cx(tool, width === w ? "border-focus bg-surface-2" : "border-line")}>
              <span aria-hidden className="rounded-full bg-text" style={{ width: w + 2, height: w + 2 }} />
            </button>
          ))}
          <button type="button" aria-label="Eraser" aria-pressed={rubbing} onClick={() => setRubbing(!rubbing)} className={cx(tool, rubbing ? "border-focus bg-surface-2" : "border-line")}>
            <Eraser size={20} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Undo"
            disabled={!history.length}
            onClick={() => {
              setStrokes(history[history.length - 1]);
              setHistory(history.slice(0, -1));
            }}
            className={cx(tool, "border-line disabled:opacity-40")}
          >
            <Undo2 size={20} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Clear"
            disabled={!strokes.length}
            onClick={() => {
              setHistory((h) => [...h, strokes]);
              setStrokes([]);
            }}
            className={cx(tool, "border-line disabled:opacity-40")}
          >
            <Trash2 size={20} aria-hidden />
          </button>
        </div>
        <div className="flex w-full max-w-[360px] items-center gap-2">
          <input
            type="text"
            aria-label="Name your drawing (optional)"
            placeholder="What is it? (optional)"
            lang={lang}
            dir="auto"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 min-w-0 flex-1 rounded-btn border border-line-strong bg-surface-2 px-3 text-body outline-none focus:border-focus"
          />
          {listen && (
            <button type="button" aria-label={rec.state === "recording" ? "Stop" : "Say its name"} onClick={() => (rec.state === "recording" ? rec.stop() : void rec.start())} className={cx(tool, "border-accent bg-accent text-accent-ink")}>
              {rec.state === "recording" ? <Square size={16} fill="currentColor" aria-hidden /> : <Mic size={20} aria-hidden />}
            </button>
          )}
        </div>
        {note && (
          <p role="alert" className="text-center text-body font-semibold">
            {note}
          </p>
        )}
      </div>
    </Dialog>
  );
}
