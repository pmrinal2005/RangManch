"use client";
import { Drama, Languages, Mic, RotateCcw, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Button } from "../common/Button";
import { LanguagePicker } from "../common/LanguagePicker";
import { PageCrop } from "../drill/PageView";

export function EndingCard({ container }: { container: HTMLElement | null }) {
  const { answer, scenes, slotScene, source, translating } = useApp();
  const safe = answer?.verdict === "safe";
  const scene = slotScene["ending-1"] ? scenes[slotScene["ending-1"]] : undefined;
  const checkRule = !safe && scene?.noConsequence;
  const rule = checkRule ? source?.rules.find((r) => r.id === scene?.sourcePath) : undefined;
  return (
    <motion.section
      aria-label={safe ? S.ending.safe : S.ending.unsafe}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 28, delay: 0.5 }}
      className="absolute inset-x-3 bottom-3 z-30 rounded-card md:inset-x-auto md:left-1/2 md:-ml-[210px] md:w-[420px] border border-line-strong bg-overlay p-4"
    >
      <div className="flex items-start gap-3">
        <span className={safe ? "text-accent" : "text-warn"}>{safe ? <Drama size={26} strokeWidth={1.75} aria-hidden /> : <TriangleAlert size={26} strokeWidth={1.75} aria-hidden />}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-h2 font-semibold">{safe ? S.ending.safe : checkRule ? S.ending.drillUnsafe : S.ending.unsafe}</h2>
          <p className="text-body text-text-2">{safe ? S.ending.safeText : checkRule ? S.ending.drillUnsafeText : S.ending.unsafeText}</p>
        </div>
      </div>
      {rule && source && (
        <div className="mt-3 grid gap-2 rounded-btn border border-line bg-surface-2 p-2.5">
          <PageCrop extraction={source} box={rule.box} />
          <p lang="en" className="text-body font-semibold">
            {rule.text}
          </p>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button icon={<RotateCcw size={18} strokeWidth={1.75} aria-hidden />} onClick={() => engine.watchAgain()} className="!px-2">
          {S.ending.again}
        </Button>
        <Button look="primary" icon={<Mic size={18} strokeWidth={2} aria-hidden />} onClick={() => engine.go("home")} className="!px-2">
          {S.ending.fresh}
        </Button>
        <LanguagePicker container={container}>
          <Button look="quiet" disabled={translating !== null} icon={<Languages size={18} strokeWidth={1.75} aria-hidden />} className="col-span-2">
            <span role="status">{translating ? S.status.translating : S.language.title}</span>
          </Button>
        </LanguagePicker>
      </div>
    </motion.section>
  );
}
