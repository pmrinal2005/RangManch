"use client";
import { Drama, Info, MessageCircle, Mic, PenLine, ScrollText, Volume2, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Sheet } from "../common/Sheet";

const ICONS: LucideIcon[] = [Mic, ScrollText, PenLine, Volume2, MessageCircle, Drama];

export function HowItWorks() {
  const { howOpen, status } = useApp();
  const products = status?.products ?? {};
  const wired = Object.keys(products).length > 0;
  return (
    <Sheet open={howOpen} onOpenChange={(o) => engine.openHow(o)} title={S.how.title} description={S.how.sub} side="center">
      <ol className="grid gap-4 md:grid-cols-6 md:gap-0">
        {S.how.nodes.map(([key, name, text], i) => {
          const Icon = ICONS[i];
          return (
            <motion.li
              key={key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 + i * 0.12, duration: 0.26 }}
              className="relative flex items-start gap-4 md:flex-col md:items-center md:gap-3 md:px-1.5 md:text-center"
            >
              {i > 0 && (
                <motion.span
                  aria-hidden
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ delay: 0.1 + i * 0.12, duration: 0.26 }}
                  className="absolute right-[calc(50%+30px)] top-6 hidden h-0.5 w-[calc(100%-60px)] origin-left bg-accent md:block"
                />
              )}
              <span className="grid size-12 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-2 text-accent">
                <Icon size={22} strokeWidth={1.75} aria-hidden />
              </span>
              <span>
                <span className="block text-body font-semibold">{name}</span>
                <span className="block text-meta text-text-2">{text}</span>
                <span className="mt-1 block text-meta font-medium text-violet">{products[key] ? S.how.by(products[key]) : S.how.sample}</span>
              </span>
            </motion.li>
          );
        })}
      </ol>
      {!wired && (
        <p className="mt-6 flex gap-3 rounded-btn border border-line bg-surface-2 p-4 text-body text-text-2">
          <Info size={20} strokeWidth={1.75} aria-hidden className="shrink-0" />
          {S.how.sampleNote}
        </p>
      )}
      <h3 className="mb-2 mt-6 text-body font-semibold">{S.how.limits}</h3>
      <ul className="grid list-disc gap-1.5 pl-5 text-body text-text-2">
        {S.how.limitList.map((l) => (
          <li key={l}>{l}</li>
        ))}
        <li className="font-semibold text-text">{S.how.privacy}</li>
      </ul>
    </Sheet>
  );
}
