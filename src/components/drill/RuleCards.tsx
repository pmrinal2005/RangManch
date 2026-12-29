"use client";
import { Check, ChevronLeft, ChevronRight, FileUp } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Extraction } from "@/lib/contracts";
import { engine } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";
import { Skeleton } from "../common/Skeleton";
import { cropRatio, PageCrop } from "./PageView";

/** Verbatim rules, each with its page number and its crop. A person checks them before the drill. */
export function RuleCards({
  extraction,
  image,
  reading,
  active,
  playing,
  badge,
  beat,
  making,
  onActive,
  onMake,
  onAnother,
}: {
  extraction: Extraction | null;
  image: string | null;
  reading: boolean;
  active: string | null;
  /** The rule behind the scene on stage. */
  playing: string | null;
  /** What the lit card is to the scene on stage. */
  badge: string;
  /** The scene on stage, so its card is brought back into view on every change of scene. */
  beat: string;
  making: boolean;
  onActive: (id: string | null) => void;
  onMake: () => void;
  onAnother: () => void;
}) {
  if (!extraction || reading) {
    return (
      <div className="grid gap-3">
        {reading ? <Skeleton className="rule-strip rounded-btn" /> : <span aria-hidden className="rule-strip rounded-btn border-2 border-dashed border-line" />}
        <p className="text-body text-text-2">{reading ? S.drill.reading : S.drill.waitingRules}</p>
      </div>
    );
  }
  if (!extraction.rules.length) {
    return (
      <div role="alert" className="grid justify-items-start gap-3 rounded-card bg-surface-2 p-5">
        <p className="text-[17px] font-bold leading-6">{S.drill.noRules}</p>
        <p className="text-body text-text-2">{S.drill.noRulesText}</p>
        <Button look="primary" icon={<FileUp size={18} strokeWidth={2} aria-hidden />} onClick={onAnother}>
          {S.drill.another}
        </Button>
      </div>
    );
  }
  return (
    <div className="rules-body flex min-h-0 flex-col">
      <p className="mb-2 text-body text-text-2">{S.drill.compare}</p>
      <RuleStrip key={extraction.id} extraction={extraction} image={image} active={active} playing={playing} badge={badge} beat={beat} onActive={onActive} />
      <Button look="primary" className="mt-3 min-h-12 w-full shrink-0 !px-2" disabled={making} icon={<Check size={20} strokeWidth={2.25} aria-hidden />} onClick={onMake}>
        {S.drill.make}
      </Button>
    </div>
  );
}

/**
 * The rules side by side, one in view and a sliver of its neighbours. Every move
 * scrolls the strip itself, never the window.
 */
function RuleStrip({
  extraction,
  image,
  active,
  playing,
  badge,
  beat,
  onActive,
}: {
  extraction: Extraction;
  image: string | null;
  active: string | null;
  playing: string | null;
  badge: string;
  beat: string;
  onActive: (id: string | null) => void;
}) {
  const { rules } = extraction;
  const strip = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);
  /** The card an arrow is heading for, so passing cards do not move the counter back. */
  const heading = useRef<number | null>(null);
  const atNow = useRef(0);
  useEffect(() => {
    atNow.current = at;
  }, [at]);

  const leftOf = useCallback((i: number) => {
    const el = strip.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (!el || !card) return null;
    return Math.max(0, Math.min(el.scrollWidth - el.clientWidth, card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2));
  }, []);
  const centre = useCallback(
    (i: number, smooth = true) => {
      const left = leftOf(i);
      if (left !== null) strip.current?.scrollTo({ left, behavior: smooth && !engine.reduced ? "smooth" : "auto" });
    },
    [leftOf],
  );
  const go = (i: number, focus = false) => {
    const next = Math.max(0, Math.min(rules.length - 1, i));
    heading.current = next;
    setAt(next);
    centre(next);
    if (focus) strip.current?.children[next]?.querySelector("button")?.focus({ preventScroll: true });
  };

  // Follow the scene on stage.
  useEffect(() => {
    const i = rules.findIndex((r) => r.id === playing);
    if (i < 0) return;
    heading.current = null;
    centre(i);
  }, [playing, beat, rules, centre]);

  // A new width (layout change, rotation) keeps the same card in the middle.
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const watch = new ResizeObserver(() => centre(atNow.current, false));
    watch.observe(el);
    return () => watch.disconnect();
  }, [centre]);

  const onScroll = () => {
    const el = strip.current;
    if (!el) return;
    if (heading.current !== null) {
      const goal = leftOf(heading.current);
      if (goal !== null && Math.abs(el.scrollLeft - goal) < 2) heading.current = null;
      return;
    }
    const middle = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let gap = Infinity;
    Array.from(el.children as HTMLCollectionOf<HTMLElement>).forEach((card, i) => {
      const d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle);
      if (d < gap) [best, gap] = [i, d];
    });
    setAt(best);
  };
  const byHand = () => {
    heading.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLOListElement>) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: rules.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      return go(to, true);
    }
    // A long rule scrolls inside its own card.
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const text = (e.target as HTMLElement).querySelector<HTMLElement>("[data-rule-text]");
      if (!text || text.scrollHeight <= text.clientHeight) return;
      e.preventDefault();
      text.scrollBy({ top: e.key === "ArrowDown" ? 40 : -40 });
    }
  };

  const arrow = "press grid size-11 shrink-0 place-items-center rounded-btn border border-line-strong bg-surface-2 text-text hover:border-focus disabled:cursor-default disabled:border-line disabled:text-text-3 disabled:opacity-40";

  return (
    <>
      <ol
        ref={strip}
        aria-label={S.drill.two}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        onPointerDown={byHand}
        onWheel={byHand}
        onTouchStart={byHand}
        className="rule-strip no-bar relative flex snap-x snap-mandatory gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain px-[6%]"
      >
        {rules.map((r, i) => {
          const on = active === r.id;
          return (
            <motion.li key={r.id} data-rule-card={r.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 3) * 0.04, duration: 0.26 }} className="h-full min-w-0 shrink-0 basis-full snap-center">
              <button
                type="button"
                aria-pressed={on}
                onPointerEnter={(e) => e.pointerType === "mouse" && onActive(r.id)}
                onPointerLeave={(e) => e.pointerType === "mouse" && onActive(null)}
                onFocus={() => onActive(r.id)}
                onBlur={() => onActive(null)}
                onClick={() => {
                  onActive(r.id);
                  if (i !== at) go(i);
                }}
                className={cx("flex size-full flex-col overflow-hidden rounded-btn border bg-surface-1 p-3 text-left -outline-offset-2!", on ? "border-focus ring-1 ring-focus ring-inset" : "border-line hover:border-line-strong")}
              >
                <span className="mb-1.5 flex h-6 w-full shrink-0 items-center justify-between gap-2 text-meta">
                  <span className="flex min-w-0 items-center font-extrabold text-focus">
                    {i + 1}
                    {playing === r.id && <span className="ml-2 truncate rounded-chip bg-focus px-2 py-0.5 text-tiny font-bold text-focus-ink">{badge}</span>}
                  </span>
                  <span className="shrink-0 text-text-2">{S.drill.page(r.page)}</span>
                </span>
                <span lang="en" data-rule-text className="rule-text block min-h-0 w-full shrink overflow-y-auto text-body font-bold">
                  {r.text}
                </span>
                {/* The preview takes what the words leave, and shrinks to fit rather than being cut off. */}
                <span className="mt-2 block min-h-[24%] w-full flex-1 basis-0 [container-type:size]">
                  <span className="mx-auto block" style={{ width: `min(100cqw, calc(100cqh * ${cropRatio(extraction, r.box)}))` }}>
                    <PageCrop extraction={extraction} image={image} box={r.box} />
                  </span>
                </span>
              </button>
            </motion.li>
          );
        })}
      </ol>
      <div className="mt-2 flex shrink-0 items-center justify-between gap-2">
        <button type="button" aria-label={S.drill.prevRule} title={S.drill.prevRule} disabled={at <= 0} onClick={() => go(at - 1)} className={arrow}>
          <ChevronLeft size={20} strokeWidth={2.25} aria-hidden />
        </button>
        <p aria-live="polite" data-testid="rule-position" className="text-meta font-bold tabular-nums">
          {at + 1} / {rules.length}
        </p>
        <button type="button" aria-label={S.drill.nextRule} title={S.drill.nextRule} disabled={at >= rules.length - 1} onClick={() => go(at + 1)} className={arrow}>
          <ChevronRight size={20} strokeWidth={2.25} aria-hidden />
        </button>
      </div>
    </>
  );
}
