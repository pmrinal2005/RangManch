"use client";
import { Check, FileUp } from "lucide-react";
import { motion } from "motion/react";
import type { Extraction } from "@/lib/contracts";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";
import { Skeleton } from "../common/Skeleton";
import { PageCrop } from "./PageView";

/** Verbatim rules, each with its page number and its crop. A person checks them before the drill. */
export function RuleCards({
  extraction,
  image,
  reading,
  active,
  playing,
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
  making: boolean;
  onActive: (id: string | null) => void;
  onMake: () => void;
  onAnother: () => void;
}) {
  if (!extraction || reading) {
    return (
      <div className="grid gap-3">
        {[0, 1, 2].map((i) => (reading ? <Skeleton key={i} className="h-28 rounded-btn" /> : <span key={i} aria-hidden className="h-28 rounded-btn border-2 border-dashed border-line" />))}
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
    <>
      <p className="mb-3 text-body text-text-2">{S.drill.compare}</p>
      <ol className="grid gap-3">
        {extraction.rules.map((r, i) => {
          const on = active === r.id;
          return (
            <motion.li key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.26 }}>
              <button
                type="button"
                aria-pressed={on}
                onPointerEnter={(e) => e.pointerType === "mouse" && onActive(r.id)}
                onPointerLeave={(e) => e.pointerType === "mouse" && onActive(null)}
                onFocus={() => onActive(r.id)}
                onBlur={() => onActive(null)}
                onClick={() => onActive(r.id)}
                className={cx("press block w-full rounded-btn border bg-surface-1 p-3 text-left", on ? "border-focus ring-1 ring-focus" : "border-line hover:border-line-strong")}
              >
                <span className="mb-1.5 flex items-center justify-between text-meta">
                  <span className="font-extrabold text-focus">
                    {i + 1}
                    {playing === r.id && <span className="ml-2 rounded-chip bg-focus px-2 py-0.5 text-tiny font-bold text-focus-ink">{S.drill.ruleNow}</span>}
                  </span>
                  <span className="text-text-2">{S.drill.page(r.page)}</span>
                </span>
                <span lang="en" className="mb-2.5 block text-body font-bold">
                  {r.text}
                </span>
                <PageCrop extraction={extraction} image={image} box={r.box} />
              </button>
            </motion.li>
          );
        })}
      </ol>
      <Button look="primary" className="mt-4 min-h-12 w-full" disabled={making} icon={<Check size={20} strokeWidth={2.25} aria-hidden />} onClick={onMake}>
        {S.drill.make}
      </Button>
    </>
  );
}
