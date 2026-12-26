"use client";
import { Info, TriangleAlert, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { engine, useApp } from "@/lib/state/engine";
import type { Toast as ToastData } from "@/lib/state/machine";
import { S } from "@/lib/strings";

function Countdown({ until }: { until: number }) {
  const [left, setLeft] = useState(() => Math.max(1, Math.ceil((until - Date.now()) / 1000)));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(1, Math.ceil((until - Date.now()) / 1000))), 250);
    return () => clearInterval(id);
  }, [until]);
  return <>{S.toast.busy(left)}</>;
}

function Item({ toast }: { toast: ToastData }) {
  const bad = toast.tone === "error";
  const Icon = bad ? TriangleAlert : Info;
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
      className="pointer-events-auto flex items-center gap-3 rounded-btn border border-line-strong bg-overlay py-1 pl-4 pr-1 text-body text-text shadow-float"
    >
      <Icon size={20} strokeWidth={1.75} aria-hidden className={bad ? "shrink-0 text-danger" : "shrink-0 text-focus"} />
      <span className="flex-1 py-2">{toast.until ? <Countdown until={toast.until} /> : toast.text}</span>
      <button type="button" onClick={() => engine.dismiss(toast.id)} className="press grid size-11 shrink-0 place-items-center rounded-btn text-text-2 hover:text-text" aria-label={S.toast.dismiss}>
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </motion.li>
  );
}

/** Top right, or across the top on phones. Errors stay until dismissed. */
export function Toasts() {
  const { toasts } = useApp();
  return (
    <ul role="status" className="pointer-events-none fixed inset-x-4 top-[calc(12px+env(safe-area-inset-top))] z-[70] grid gap-2 md:left-auto md:right-5 md:top-5 md:w-[360px]">
      <AnimatePresence>
        {toasts.map((t) => (
          <Item key={t.id} toast={t} />
        ))}
      </AnimatePresence>
    </ul>
  );
}
