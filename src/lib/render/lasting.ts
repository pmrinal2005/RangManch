/**
 * Canvases that are painted once and then have to stay.
 *
 * A canvas normally keeps its pixels on the graphics card. When the browser's
 * graphics process restarts (memory pressure, driver reset, waking up), the
 * whole screen blinks and those pixels are gone for good unless someone paints
 * them again. The stage repaints every frame; a still picture does not.
 */

/** Keeps the pixels in ordinary memory, where a graphics reset cannot reach them. */
export const LASTING: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/** Paints again whenever the browser may have dropped the picture. Returns the cleanup. */
export function keepPainted(canvas: HTMLCanvasElement, repaint: () => void): () => void {
  const back = () => {
    if (!document.hidden) repaint();
  };
  canvas.addEventListener("contextrestored", repaint);
  document.addEventListener("visibilitychange", back);
  window.addEventListener("pageshow", back);
  window.addEventListener("focus", back);
  // Also catches a move to a screen with another pixel density.
  window.addEventListener("resize", back);
  return () => {
    canvas.removeEventListener("contextrestored", repaint);
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("pageshow", back);
    window.removeEventListener("focus", back);
    window.removeEventListener("resize", back);
  };
}

/** Hands a finished scratch canvas's memory back now, not whenever it is collected. */
export function release(...canvases: HTMLCanvasElement[]): void {
  for (const c of canvases) c.width = c.height = 0;
}
