import type { ReactNode } from "react";
import { cx } from "./Button";

export function Pill({ icon, children, className, tone }: { icon?: ReactNode; children: ReactNode; className?: string; tone?: "warn" | "ok" }) {
  return (
    <span
      className={cx(
        "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface-2 px-3 text-meta font-medium",
        tone === "warn" ? "text-warn" : tone === "ok" ? "text-ok" : "text-text-2",
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
