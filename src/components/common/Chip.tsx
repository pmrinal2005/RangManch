import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./style";

/** A filter that is on or off. */
export function Chip({ on, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      {...rest}
      className={cx(
        "press min-h-11 shrink-0 rounded-chip border px-3.5 text-meta font-semibold whitespace-nowrap",
        on ? "border-transparent bg-primary text-primary-ink" : "border-line bg-surface-1 text-text-2 hover:border-line-strong hover:text-text",
        className,
      )}
    />
  );
}

/** A small label. Not a control. */
export function Tag({ children, tone = "plain", className }: { children: ReactNode; tone?: "plain" | "glass" | "highlight" | "ok"; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex min-h-6 items-center gap-1.5 rounded-chip px-2 text-tiny font-bold",
        tone === "plain" && "bg-surface-2 text-text-2",
        tone === "glass" && "bg-black/60 text-white",
        tone === "highlight" && "bg-highlight text-highlight-ink",
        tone === "ok" && "bg-surface-2 text-ok",
        className,
      )}
    >
      {children}
    </span>
  );
}
