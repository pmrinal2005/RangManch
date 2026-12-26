import { cx } from "./style";

/** A quiet placeholder that keeps the space of what is coming. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx("shimmer block bg-surface-2", className)} />;
}
