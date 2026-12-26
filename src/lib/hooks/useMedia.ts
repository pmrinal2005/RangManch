"use client";
import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { useSettings } from "../storage/settings";

export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (fn: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", fn);
      return () => m.removeEventListener("change", fn);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const usePhone = () => useMedia("(max-width: 767px)");

/** True when motion should be calm: the system says so, or the reader did in Settings. */
export function useStill(): boolean {
  const system = useMedia("(prefers-reduced-motion: reduce)");
  const { reduceMotion } = useSettings();
  return system || reduceMotion;
}

const onShown = (fn: () => void) => {
  document.addEventListener("visibilitychange", fn);
  return () => document.removeEventListener("visibilitychange", fn);
};
/** False while the tab is in the background. */
export const usePageShown = () =>
  useSyncExternalStore(
    onShown,
    () => !document.hidden,
    () => true,
  );

/** Whether an element is on screen. `margin` widens the screen, for early loading. */
export function useInView(ref: RefObject<Element | null>, margin = "0px", threshold = 0): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: margin, threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin, threshold]);
  return seen;
}
