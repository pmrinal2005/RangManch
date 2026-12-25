import { cx } from "./Button";

/** Same outline as the thing it stands in for, so nothing jumps later. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx("shimmer block border border-dashed border-line-strong bg-surface-2", className)} />;
}
