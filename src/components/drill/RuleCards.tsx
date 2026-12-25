"use client";
import { Check } from "lucide-react";
import { motion } from "motion/react";
import type { Extraction } from "@/lib/contracts";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";
import { Skeleton } from "../common/Skeleton";
import { PageCrop } from "./PageView";

export function RuleCards({
  extraction,
  reading,
  active,
  onActive,
  onMake,
}: {
  extraction: Extraction | null;
  reading: boolean;
  active: string | null;
  onActive: (id: string, el: HTMLElement) => void;
  onMake: () => void;
}) {
  if (!extraction || reading) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-28 rounded-btn" />
        <Skeleton className="h-28 rounded-btn" />
        <Skeleton className="h-28 rounded-btn" />
        <p className="text-body text-text-2">{S.drill.empty}</p>
      </div>
    );
  }
  return (
    <>
      <ol className="grid gap-3">
        {extraction.rules.map((r, i) => (
          <motion.li key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.26 }}>
            <button
              type="button"
              aria-pressed={active === r.id}
              onPointerEnter={(e) => onActive(r.id, e.currentTarget)}
              onFocus={(e) => onActive(r.id, e.currentTarget)}
              onClick={(e) => onActive(r.id, e.currentTarget)}
              className={cx("press block w-full rounded-btn border bg-surface-1 p-3 text-left", active === r.id ? "border-violet" : "border-line")}
            >
              <span className="mb-2 flex items-center justify-between text-meta">
                <span className="font-bold text-violet">{i + 1}</span>
                <span className="text-text-2">{S.drill.page(r.page)}</span>
              </span>
              <span lang="en" className="mb-3 block text-body font-semibold">
                {r.text}
              </span>
              <PageCrop extraction={extraction} box={r.box} />
            </button>
          </motion.li>
        ))}
      </ol>
      <p className="mb-3 mt-4 text-body text-text-2">{S.drill.compare}</p>
      <Button look="primary" className="min-h-12 w-full" icon={<Check size={20} strokeWidth={2} aria-hidden />} onClick={onMake}>
        {S.drill.make}
      </Button>
    </>
  );
}
