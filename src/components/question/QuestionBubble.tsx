"use client";
import { motion } from "motion/react";
import { isWide } from "@/lib/format";
import { cx } from "../common/Button";
import { useApp } from "@/lib/state/engine";

/** The question itself, large and calm, above the character who asks it. */
export function QuestionBubble() {
  const { story, ask, language, aspect } = useApp();
  const wide = isWide(aspect);
  if (!story) return null;
  const { asker, text, reask } = story.question;
  const who = story.entities.find((m) => m.id === asker);
  return (
    <motion.div
      key={`${ask === 1}-${language}`}
      lang={story.language}
      initial={{ opacity: 0, y: 40, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 28, delay: 0.25 }}
      className={cx("absolute inset-x-[6%] top-[6%] z-10 rounded-stage px-4 text-center", wide ? "mx-auto max-w-[520px] pb-2 pt-3.5" : "pb-3.5 pt-5")}
      style={{ background: story.palette.light, color: story.palette.ink, transformOrigin: "50% 100%" }}
    >
      <span className="absolute -top-3.5 left-5 rounded-full px-3 py-0.5 text-meta font-bold" style={{ background: story.palette.ink, color: story.palette.light }}>
        {who?.nameLocal}
      </span>
      <p className={cx("text-balance font-semibold", wide ? "text-[clamp(13px,3.6cqw,22px)] !leading-[1.4]" : "text-[clamp(18px,6.4cqw,26px)] !leading-[1.5]")}>{ask === 1 ? reask : text}</p>
      <span aria-hidden className="absolute -bottom-2.5 left-1/2 -ml-3 size-6 rotate-45 rounded-md" style={{ background: story.palette.light }} />
    </motion.div>
  );
}
