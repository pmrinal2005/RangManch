/** Class helpers. Kept out of client modules, so server pages can use them too. */
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export type Look = "primary" | "secondary" | "quiet";
const looks: Record<Look, string> = {
  primary: "bg-primary text-primary-ink border-transparent font-bold hover:opacity-90",
  secondary: "bg-surface-2 text-text border-line font-semibold hover:border-line-strong",
  quiet: "bg-transparent text-text-2 border-transparent font-semibold hover:text-text hover:bg-surface-2",
};
export const buttonStyle = (look: Look = "secondary", className?: string) =>
  cx(
    "press inline-flex min-h-11 items-center justify-center gap-2 rounded-btn border px-4 text-body disabled:cursor-not-allowed disabled:opacity-50",
    looks[look],
    className,
  );
