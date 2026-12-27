"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type TouchEvent } from "react";
import { useApp } from "@/lib/state/engine";

/** A short wait before opening, a longer one before closing: a passing pointer does nothing. */
const OPEN_MS = 80;
const CLOSE_MS = 240;
/** Long enough for a dialog or menu to leave the screen before the pointer is looked for again. */
const SETTLE_MS = 320;

/** When the desktop rail is open, and why. Any one reason keeps it open. */
export function useRail() {
  const path = usePathname();
  const { dialog } = useApp();
  const el = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointer = useRef("mouse");
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [hover, setHover] = useState(false);
  const [keys, setKeys] = useState(false);
  const [menu, setMenuOpen] = useState(false);
  /** A dialog opened from the rail holds it open. */
  const [held, setHeld] = useState(false);
  // Both belong to the page they were set on, so navigation clears them.
  const [tappedOn, setTappedOn] = useState<string | null>(null);
  const [pinnedOn, setPinnedOn] = useState<string | null>(null);
  const tapped = tappedOn === path;
  const open = hover || keys || menu || held || tapped || pinnedOn === path;

  const hoverAfter = useCallback((next: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHover(next), ms);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A menu or dialog that closes under a still pointer sends no leave or enter event.
  const settle = useCallback(() => hoverAfter(Boolean(el.current?.matches(":hover")), 0), [hoverAfter]);
  // Its own timer: the menu closing on the way to a dialog must not let go of the rail.
  useEffect(() => {
    if (!held || dialog !== null) return;
    const t = setTimeout(() => {
      settle();
      setHeld(false);
    }, SETTLE_MS);
    return () => clearTimeout(t);
  }, [held, dialog, settle]);

  const close = useCallback(() => {
    setTappedOn(null);
    setPinnedOn(null);
  }, []);

  const setMenu = useCallback(
    (next: boolean) => {
      setMenuOpen(next);
      clearTimeout(timer.current);
      if (!next) timer.current = setTimeout(settle, SETTLE_MS);
    },
    [settle],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (open) {
          close();
          setHover(false);
          setKeys(false);
        } else setPinnedOn(path);
      } else if (e.key === "Escape" && open && !menu && !held) {
        close();
        setHover(false);
        setKeys(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, menu, held, path, close]);

  /** Menus are portals: their events bubble here in React, but they are not inside the rail. */
  const inside = (node: EventTarget | null) => node instanceof Node && Boolean(el.current?.contains(node));

  const props = {
    ref: (node: HTMLElement | null) => {
      el.current = node;
    },
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "mouse") hoverAfter(true, OPEN_MS);
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      hoverAfter(false, CLOSE_MS);
      setKeys(false);
    },
    onPointerDownCapture: (e: PointerEvent) => {
      pointer.current = e.pointerType;
    },
    // Touch and pen: a tap on the mark or on empty rail opens it. Icons still act at once.
    onClickCapture: (e: MouseEvent) => {
      if (pointer.current === "mouse" || open || !inside(e.target)) return;
      const hit = (e.target as Element).closest("a, button");
      if (hit && !hit.hasAttribute("data-brand")) return;
      e.preventDefault();
      e.stopPropagation();
      setTappedOn(path);
    },
    onTouchStart: (e: TouchEvent) => {
      swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: TouchEvent) => {
      const from = swipe.current;
      swipe.current = null;
      if (!from) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (dx > 0) setTappedOn(path);
      else close();
    },
    // Keyboard focus opens the rail. Focus left behind by a click does not.
    onFocus: (e: FocusEvent) => {
      if (inside(e.target) && (e.target as Element).matches(":focus-visible")) setKeys(true);
    },
    onBlur: (e: FocusEvent) => {
      if (!inside(e.relatedTarget)) setKeys(false);
    },
  };

  return { open, props, close, setMenu, holdForDialog: useCallback(() => setHeld(true), []), scrim: tapped };
}
