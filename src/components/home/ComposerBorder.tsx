"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { BLEED, outline, paintBloom, paintLine, pathOf, PERIOD, ramp, type Outline, type Ramp, type Shape } from "@/lib/drift/border";

const BLOOM = { opacity: 0.62, drill: 0.45, voice: 0.6 };
const LEVEL_BANDS = 16;

/**
 * The travelling hairline round the composer and its selected tab. Decorative:
 * it lies over the card, takes no clicks and clips nothing. Must be a child of
 * the positioned element that the card fills.
 */
export function ComposerBorder({ tab, listening, levels }: { tab: number; listening: boolean; levels: (out: Float32Array) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const bloom = useRef<HTMLCanvasElement>(null);
  const line = useRef<HTMLCanvasElement>(null);
  // What the loop reads each frame, so a change never restarts the animation.
  const live = useRef({ tab, listening, levels });
  const refresh = useRef<() => void>(() => undefined);

  useLayoutEffect(() => {
    const box = host.current;
    const card = box?.parentElement;
    const glow = bloom.current;
    const crisp = line.current;
    const bc = glow?.getContext("2d");
    const lc = crisp?.getContext("2d");
    if (!box || !card || !clip.current || !glow || !crisp || !bc || !lc) return;
    const wrap = clip.current;
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const heard = new Float32Array(LEVEL_BANDS);

    let shape: Outline | null = null;
    let path: Path2D | null = null;
    let colours: Ramp | null = null;
    let coloursKey = "";
    let dpr = 1;
    let turn = 0;
    let warm = 0;
    let drill = 0;
    let voice = 0;
    let raf = 0;
    let last = 0;
    let seen = true;

    const still = () => media.matches || root.dataset.motion === "reduce";
    const paper = () => Boolean(root.dataset.theme) && root.dataset.theme !== "stage";

    function measure() {
      const frame = card!.getBoundingClientRect();
      const tabs = card!.querySelectorAll<HTMLElement>('[role="tab"]');
      const chosen = tabs[live.current.tab]?.getBoundingClientRect();
      if (!chosen || !frame.width) return;
      const geometry: Shape = {
        width: frame.width,
        height: frame.height,
        tabLeft: chosen.left - frame.left,
        tabRight: chosen.right - frame.left,
        seam: chosen.bottom - frame.top,
        first: live.current.tab === 0,
        last: live.current.tab === tabs.length - 1,
      };
      shape = outline(geometry);
      path = new Path2D(pathOf(shape));

      dpr = Math.min(window.devicePixelRatio || 1, 3);
      const width = Math.ceil((frame.width + BLEED * 2) * dpr);
      const height = Math.ceil((frame.height + BLEED * 2) * dpr);
      for (const canvas of [glow!, crisp!]) {
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
          canvas.style.width = `${width / dpr}px`;
          canvas.style.height = `${height / dpr}px`;
        }
      }
      // The bloom shows only outside the outline, so the card stays solid and calm.
      wrap.style.clipPath = `path(evenodd, "M0 0H${width / dpr}V${height / dpr}H0Z ${pathOf(shape, BLEED)}")`;
      box!.dataset.tab = String(live.current.tab);
    }

    function draw() {
      if (!shape || !path) return;
      const shade = paper() ? "ink" : "glow";
      const key = `${shade}|${warm.toFixed(2)}|${drill.toFixed(2)}`;
      if (key !== coloursKey || !colours) {
        coloursKey = key;
        colours = ramp(shade, warm, drill);
      }
      for (const c of [bc!, lc!]) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, crisp!.width, crisp!.height);
        c.setTransform(dpr, 0, 0, dpr, BLEED * dpr, BLEED * dpr);
      }
      paintLine(lc!, shape, path, colours, turn);
      // Paper gets the line only: no neon on cream.
      if (shade === "glow") {
        paintBloom(bc!, shape, colours, turn);
        glow!.style.opacity = String((BLOOM.opacity * (1 - (1 - BLOOM.drill) * drill) * (1 + BLOOM.voice * voice)).toFixed(3));
      }
    }

    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const { listening: open, tab: at } = live.current;
      const ease = 1 - Math.exp(-dt * 2.5);
      warm += ((open ? 1 : 0) - warm) * ease;
      drill += ((at === 2 ? 1 : 0) - drill) * ease;
      let loud = 0;
      if (open) {
        live.current.levels(heard);
        loud = Math.min(1, (heard.reduce((sum, v) => sum + v, 0) / LEVEL_BANDS) * 2);
      }
      voice += (loud - voice) * (1 - Math.exp(-dt * (loud > voice ? 9 : 3)));
      // Speeds are blended, not positions, so the arcs never jump.
      const base = 1 / PERIOD.calm;
      const speed = base + (1 / PERIOD.listening - base) * warm + (1 / PERIOD.drill - base) * drill * (1 - warm);
      turn = (turn + dt * speed * (1 + 0.5 * voice)) % 1;
      draw();
    }

    /** Animates only while motion is wanted and the composer can be seen. */
    function run() {
      cancelAnimationFrame(raf);
      raf = 0;
      box!.dataset.still = String(still());
      if (still()) {
        warm = live.current.listening ? 1 : 0;
        drill = live.current.tab === 2 ? 1 : 0;
        voice = 0;
        turn = 0;
        draw();
        return;
      }
      draw();
      if (document.hidden || !seen) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }

    const redo = () => {
      measure();
      run();
    };
    refresh.current = redo;

    const sizes = new ResizeObserver(redo);
    sizes.observe(card);
    const view = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      run();
    });
    view.observe(card);
    const themes = new MutationObserver(run);
    themes.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-motion"] });
    media.addEventListener("change", run);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("resize", redo);
    redo();

    return () => {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      view.disconnect();
      themes.disconnect();
      media.removeEventListener("change", run);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("resize", redo);
      refresh.current = () => undefined;
    };
  }, []);

  // Before paint, so a new tab and its outline appear in the same frame.
  useLayoutEffect(() => {
    live.current.tab = tab;
    live.current.listening = listening;
    refresh.current();
  }, [tab, listening]);
  useEffect(() => {
    live.current.levels = levels;
  }, [levels]);

  return (
    <div ref={host} aria-hidden data-testid="composer-border" className="composer-border pointer-events-none absolute -inset-3">
      <div ref={clip} className="absolute inset-0">
        <canvas ref={bloom} className="composer-bloom absolute left-0 top-0" />
      </div>
      <canvas ref={line} className="absolute left-0 top-0" />
    </div>
  );
}
