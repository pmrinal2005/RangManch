import type { ReactNode } from "react";

export function NodeCard({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="card min-w-0 self-start p-5">
      <h2 className="mb-4 flex items-center gap-3 text-[18px] font-semibold leading-6">
        <span className="grid h-7 w-9 place-items-center rounded-chip bg-surface-2 text-meta font-bold text-violet">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
