import type { ButtonHTMLAttributes, ReactNode } from "react";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

type Look = "primary" | "secondary" | "quiet";
const looks: Record<Look, string> = {
  primary: "bg-accent text-accent-ink border-transparent font-semibold",
  secondary: "bg-surface-2 text-text border-line font-semibold",
  quiet: "bg-transparent text-text-2 border-transparent hover:text-text font-medium",
};

export function Button({
  look = "secondary",
  icon,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; icon?: ReactNode }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "press inline-flex min-h-11 items-center justify-center gap-2 rounded-btn border px-4 text-body disabled:cursor-not-allowed disabled:opacity-50",
        looks[look],
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}
