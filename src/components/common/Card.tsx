import type { ReactNode } from "react";
import { cx } from "./Button";

export function Card({ title, aside, children, className, id }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={cx("card p-5", className)} aria-labelledby={title && id ? id : undefined}>
      {title && (
        <header className="mb-4 flex items-center justify-between gap-3">
          <h2 id={id} className="text-body font-semibold text-text">
            {title}
          </h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}
