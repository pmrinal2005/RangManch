/** A proscenium arch: curtains drawn back over a lit floor. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden className="shrink-0">
      <path d="M3 33V15C3 7.3 9.7 3 18 3s15 4.3 15 12v18" stroke="var(--accent)" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M7.5 30V16.5c0-5 4.4-8.6 10.5-9-1.6 8.5-4.6 15.5-10.5 22.5Z" fill="var(--accent)" />
      <path d="M28.5 30V16.5c0-5-4.4-8.6-10.5-9 1.6 8.5 4.6 15.5 10.5 22.5Z" fill="var(--accent)" opacity=".62" />
      <ellipse cx="18" cy="30.5" rx="6.5" ry="2" fill="var(--text)" />
    </svg>
  );
}
