"use client";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { buttonStyle, cx, type Look } from "./style";
import { Tip } from "./Tooltip";

export { buttonStyle, cx, type Look };

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; icon?: ReactNode }>(function Button(
  { look = "secondary", icon, children, className, ...rest },
  ref,
) {
  return (
    <button ref={ref} type="button" {...rest} className={buttonStyle(look, className)}>
      {icon}
      {children}
    </button>
  );
});

/** An icon on its own always carries a name and a tooltip. 44px, always. */
export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tip?: string; side?: "top" | "right" | "bottom" | "left" }
>(function IconButton({ label, tip, side, className, children, ...rest }, ref) {
  return (
    <Tip label={tip ?? label} side={side}>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        {...rest}
        className={cx("press grid size-11 shrink-0 place-items-center rounded-btn text-text-2 hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:opacity-40", className)}
      >
        {children}
      </button>
    </Tip>
  );
});
