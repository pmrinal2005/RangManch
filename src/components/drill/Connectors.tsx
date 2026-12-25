import { cx } from "../common/Button";

/** The thin line between two numbered cards. Sideways on desktop, down on phones. */
export function NodeLink({ lit }: { lit: boolean }) {
  const colour = lit ? "var(--accent)" : "var(--line-strong)";
  return (
    <div aria-hidden className="grid place-items-center">
      <svg viewBox="0 0 56 40" className="hidden h-10 w-full lg:block" fill="none">
        <path d="M2 10C26 10 26 30 48 30" stroke={colour} strokeWidth="2" />
        <circle cx="4" cy="10" r="4" fill={colour} />
        <circle cx="50" cy="30" r="5" fill={colour} />
      </svg>
      <span className="flex flex-col items-center lg:hidden">
        <span className="h-7 w-0.5" style={{ background: colour }} />
        <span className={cx("-mt-1 size-2.5 rounded-full")} style={{ background: colour }} />
      </span>
    </div>
  );
}

/** Joins the chosen rule to its box on the page. */
export function RuleLink({ d }: { d: string | null }) {
  if (!d) return null;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 z-10 hidden size-full overflow-visible lg:block" fill="none">
      <path key={d} d={d} pathLength={1} stroke="var(--accent)" strokeWidth="2" className="rule-link" />
    </svg>
  );
}
