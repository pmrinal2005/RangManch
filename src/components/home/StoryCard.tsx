"use client";
import { Play, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Idea } from "@/fixtures/ideas";
import type { Showcase } from "@/fixtures/showcases";
import { engine } from "@/lib/state/engine";
import { askComposer, usePreviewTurn } from "@/lib/state/ui";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { Tag } from "../common/Chip";
import { cx } from "../common/Button";
import { AppLink } from "../shell/AppLink";
import { SceneCanvas } from "./Art";
import { IdeaArt } from "./IdeaArt";

const PREVIEW_MS = 3000;
const clock = (s: number) => `0:${String(s).padStart(2, "0")}`;

const enter = (i: number) => ({
  initial: { opacity: 0, y: 8 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "0px 0px -40px 0px" },
  transition: { delay: (i % 6) * 0.04, duration: 0.26, ease: [0.2, 0.8, 0.2, 1] as const },
});

/** A finished story. The poster is a real scene, and pointing at it plays three silent seconds. */
export function StoryCard({ showcase: s, index }: { showcase: Showcase; index: number }) {
  const [near, setNear] = useState(false);
  const live = usePreviewTurn(`card-${s.slug}`, near);
  useEffect(() => {
    if (!near) return;
    const id = setTimeout(() => setNear(false), PREVIEW_MS);
    return () => clearTimeout(id);
  }, [near]);
  return (
    <motion.li {...enter(index)}>
      <AppLink
        href={`/showcase/${s.slug}`}
        prefetch
        onClick={() => engine.setLaunch(`card-${s.slug}`)}
        onPointerEnter={(e) => e.pointerType === "mouse" && setNear(true)}
        onPointerLeave={() => setNear(false)}
        onFocus={() => setNear(true)}
        onBlur={() => setNear(false)}
        className="lift group relative block aspect-video overflow-hidden rounded-card border border-line bg-surface-1"
      >
        <motion.span layoutId={`card-${s.slug}`} aria-hidden className="absolute inset-0 bg-[#17111c]" style={{ borderRadius: 16 }} />
        <SceneCanvas showcase={s} live={live} className="absolute inset-0 size-full" />
        <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/85 via-black/25 via-45% to-transparent" />
        <span className="absolute inset-x-3 top-3 flex justify-between gap-2">
          <Tag tone="glass">{s.type === "drill" ? S.gallery.drill : S.gallery.story}</Tag>
          <Tag tone="glass">{clock(s.seconds)}</Tag>
        </span>
        <span aria-hidden className="absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="grid size-14 place-items-center rounded-full bg-white text-[#101013]">
            <Play size={24} strokeWidth={1.75} fill="currentColor" className="translate-x-0.5" />
          </span>
        </span>
        <span className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3 text-white">
          <span lang={s.language} className={cx("min-w-0 text-[20px] font-extrabold", s.language === "en" && "leading-6 tracking-[-0.01em]")}>
            {s.title}
          </span>
          <span lang={s.language} className="shrink-0 text-meta font-semibold text-white/85">
            {LANGUAGE_NAMES[s.language].native}
          </span>
        </span>
      </AppLink>
    </motion.li>
  );
}

/** An idea nobody has made yet. It fills the Type tab instead of playing. */
export function IdeaCard({ idea, index }: { idea: Idea; index: number }) {
  return (
    <motion.li {...enter(index)}>
      <button
        type="button"
        onClick={() => askComposer({ kind: "type", text: idea.text })}
        className="lift group relative flex aspect-video w-full flex-col overflow-hidden rounded-card border border-dashed border-line-strong bg-surface-1 text-left"
      >
        <span className="relative block min-h-0 w-full flex-1 overflow-hidden">
          <IdeaArt id={idea.id} className="absolute inset-0 size-full" />
          <span className="absolute left-3 top-3">
            <Tag tone="highlight">{S.gallery.idea}</Tag>
          </span>
        </span>
        <span className="flex w-full shrink-0 items-center justify-between gap-3 px-3.5 py-2.5">
          <span lang={idea.language} className="min-w-0 text-body font-semibold leading-snug">
            {idea.text}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-chip bg-surface-2 px-2.5 py-1.5 text-meta font-bold text-text group-hover:bg-primary group-hover:text-primary-ink">
            <Sparkles size={14} strokeWidth={1.75} aria-hidden />
            {S.gallery.tryThis}
          </span>
        </span>
      </button>
    </motion.li>
  );
}
