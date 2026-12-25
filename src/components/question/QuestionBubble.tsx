"use client";
import { motion } from "motion/react";
import { useApp } from "@/lib/state/engine";

/** The question itself, large and calm, above the character who asks it. */
export function QuestionBubble() {
  const { story, ask, language } = useApp();
  if (!story) return null;
  const asker = story.cast.find((m) => m.id === story.question.asker);
  const text = ask === 1 ? story.question.reask : story.question.text;
  return (
    <motion.div
      key={`${ask === 1}-${language}`}
      lang={story.language}
      initial={{ opacity: 0, y: 40, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 28, delay: 0.25 }}
      className="absolute inset-x-[6%] top-[7%] rounded-stage px-5 pb-4 pt-5 text-center"
      style={{ background: story.palette.light, color: story.palette.ink, transformOrigin: "50% 100%" }}
    >
      <span className="absolute -top-3.5 left-5 rounded-full px-3 py-0.5 text-[14px] font-bold" style={{ background: story.palette.ink, color: story.palette.light }}>
        {asker?.name}
      </span>
      <p className="text-balance text-[clamp(18px,6.8cqw,28px)] font-semibold !leading-[1.5]">{text}</p>
      <span aria-hidden className="absolute -bottom-3 left-1/2 size-7 -translate-x-1/2 rotate-45 rounded-md" style={{ background: story.palette.light }} />
    </motion.div>
  );
}
