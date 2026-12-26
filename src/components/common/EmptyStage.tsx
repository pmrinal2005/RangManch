/** An empty stage with the lamp still on. Drawn by hand for missing pages and errors. */
export function EmptyStage({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 190" aria-hidden className={className} fill="none">
      <rect width="320" height="190" rx="16" fill="#17111C" />
      <path d="M28 0h264v132H28z" fill="#231929" />
      <path d="M0 132h320v42a16 16 0 0 1-16 16H16a16 16 0 0 1-16-16Z" fill="#4A3040" />
      <path d="M150 0h20l58 156H92Z" fill="#FFD696" opacity=".18" />
      <ellipse cx="160" cy="156" rx="70" ry="12" fill="#FFDEAA" opacity=".5" />
      <path d="M0 16A16 16 0 0 1 16 0h40C46 60 52 120 36 190H16a16 16 0 0 1-16-16Z" fill="#8F2F3F" />
      <path d="M320 16a16 16 0 0 0-16-16h-40c10 60 4 120 20 190h20a16 16 0 0 0 16-16Z" fill="#8F2F3F" />
      <path d="M18 2c-6 60 0 120-6 186M38 0c-8 60-2 120-14 190M302 2c6 60 0 120 6 186M282 0c8 60 2 120 14 190" stroke="#6D2130" strokeWidth="3" />
      <path d="M14 0h292v14q-24 18-49 0-24 18-48 0-25 18-49 0-24 18-48 0-25 18-49 0-24 18-49 0Z" fill="#A33A4B" stroke="#6D2130" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M132 156q0-34 28-34t28 34" stroke="#FFF3DF" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" />
      <circle cx="160" cy="104" r="15" stroke="#FFF3DF" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" />
    </svg>
  );
}
