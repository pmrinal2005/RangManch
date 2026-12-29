/** The thin line between two numbered cards. Sideways on desktop, down on phones. */
export function Connector({ lit }: { lit: boolean }) {
  const colour = lit ? "var(--focus)" : "var(--line-strong)";
  return (
    <div aria-hidden className="drill-connector grid place-items-center min-[1100px]:self-start min-[1100px]:pt-7">
      <svg viewBox="0 0 40 12" className="hidden h-3 w-full min-[1100px]:block" fill="none">
        <path d="M4 6h32" stroke={colour} strokeWidth="1.5" />
        <circle cx="5" cy="6" r="3.5" fill={colour} />
        <circle cx="35" cy="6" r="3.5" fill={colour} />
      </svg>
      <svg viewBox="0 0 12 32" className="h-8 w-3 min-[1100px]:hidden" fill="none">
        <path d="M6 4v24" stroke={colour} strokeWidth="1.5" />
        <circle cx="6" cy="4" r="3.5" fill={colour} />
        <circle cx="6" cy="28" r="3.5" fill={colour} />
      </svg>
    </div>
  );
}
