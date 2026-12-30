"use client";
import { Home, Languages, Mic, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";
import { LanguagePicker } from "../common/LanguagePicker";
import { PageCrop } from "../drill/PageView";
import { newStory } from "../shell/NewStoryCard";
import { ReelButton } from "../reel/ReelButton";
import { WrapActions } from "../wrap/Wrap";
import { STUDIO } from "@/lib/routes";

/** What happens after the last line. Kind either way: no buzzer and no red. */
export function EndingCard({ onFresh, docked }: { onFresh?: () => void; docked?: boolean }) {
  const { outcome, decisions, mode, scenes, slotScene, source, translating, story } = useApp();
  // The ending on stage decides the words here, never an answer still being given.
  const safe = outcome?.verdict === "safe";
  const drill = mode === "drill";
  const freeTwist = !drill && outcome?.kind === "twist";
  const scene = slotScene["ending-1"] ? scenes[slotScene["ending-1"]] : undefined;
  const checkRule = !safe && scene?.noConsequence;
  const rule = checkRule ? source?.rules.find((r) => r.id === scene?.sourcePath) : undefined;
  const title = freeTwist ? S.ending.twist : safe ? S.ending.safe : checkRule ? S.ending.drillUnsafe : S.ending.unsafe;
  const n = drill ? (source?.rules.findIndex((r) => r.id === scene?.sourcePath) ?? -1) : -1;
  const words = n < 0 ? "" : (source?.rules[n].text ?? "");
  const partly = decisions[decisions.length - 1]?.rating === "caution";
  const text = freeTwist
    ? S.ending.twistText
    : n >= 0
      ? safe
        ? S.ending.drillSafeText(n + 1, words)
        : checkRule
          ? S.ending.drillCheckText(n + 1, partly)
          : (partly ? S.ending.drillPartlyText : S.ending.drillWrongText)(n + 1, words)
      : safe
        ? S.ending.safeText
        : S.ending.unsafeText;
  const icon = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;
  const small = { ...icon, className: "@max-[330px]:hidden" };
  return (
    <motion.section
      aria-label={title}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 28, delay: 0.5 }}
      className={cx("ending-card z-30 rounded-[20px] border border-line-strong bg-overlay p-4 text-text shadow-float", docked ? "mt-3" : "absolute inset-x-2 bottom-2 max-h-[calc(100%-16px)] overflow-y-auto")}
    >
      <h2 className="end-title flex items-center gap-2.5 text-[22px] font-extrabold leading-7">
        <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden>
          <circle cx="12" cy="12" r="11" fill={story?.palette.secondary ?? "#F5B942"} />
          <path d={safe ? "M7 13.5q5 5 10 0" : "M8 15.5h8"} fill="none" stroke="#241A2B" strokeWidth="2" strokeLinecap="round" />
          <circle cx="8.5" cy="9.5" r="1.5" fill="#241A2B" />
          <circle cx="15.5" cy="9.5" r="1.5" fill="#241A2B" />
        </svg>
        {title}
      </h2>
      <p className="end-sub mt-0.5 text-body text-text-2">{text}</p>
      {rule && source && (
        <div className="end-rule mt-3 grid gap-2 rounded-btn bg-surface-2 p-2.5">
          <PageCrop extraction={source} box={rule.box} />
          <p lang="en" className="text-meta font-bold">
            {rule.text}
          </p>
        </div>
      )}
      <WrapActions className="end-wrap mt-3" />
      <ReelButton className="end-reel mt-2" />
      <div className="end-actions mt-2 grid grid-cols-2 gap-2">
        <Button look="primary" icon={<Mic {...icon} strokeWidth={2} />} onClick={onFresh ?? newStory} className="col-span-2">
          {onFresh ? S.ending.freshDrill : S.ending.fresh}
        </Button>
        <Button icon={<RotateCcw {...small} />} onClick={() => engine.watchAgain()} className="whitespace-nowrap !px-2">
          {S.ending.again}
        </Button>
        <Button icon={<Home {...small} />} onClick={() => engine.go(STUDIO)} className="!px-2">
          {S.ending.home}
        </Button>
        <LanguagePicker>
          <Button look="quiet" disabled={!engine.canSwitch} icon={<Languages {...icon} />} className="col-span-2 !min-h-11">
            {translating ? S.status.translating : engine.canSwitch ? S.ending.language : S.tools.oneLanguage}
          </Button>
        </LanguagePicker>
      </div>
    </motion.section>
  );
}
