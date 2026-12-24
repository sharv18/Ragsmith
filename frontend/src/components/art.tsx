/** Drawings for headers and empty screens. They show the idea, never data. Red marks a failure. */
export type ArtName = "documents" | "ask" | "test" | "improve" | "connect";

const drawings: Record<ArtName, React.ReactNode> = {
  documents: (
    <>
      <rect x="10" y="14" width="44" height="56" rx="5" className="fill-none stroke-current opacity-40" />
      <rect x="20" y="8" width="44" height="56" rx="5" className="fill-none stroke-current" />
      <path d="M28 22h28M28 30h28M28 38h18" className="stroke-current" />
      <path d="M70 36h12m-5-5 5 5-5 5" className="fill-none stroke-current" />
      <rect x="90" y="12" width="24" height="14" rx="3" className="fill-current" />
      <rect x="90" y="31" width="24" height="14" rx="3" className="fill-current opacity-70" />
      <rect x="90" y="50" width="24" height="14" rx="3" className="fill-current opacity-40" />
    </>
  ),
  ask: (
    <>
      <path d="M12 16h58a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H34L20 62V52h-8a6 6 0 0 1-6-6V22a6 6 0 0 1 6-6Z" className="fill-none stroke-current" />
      <path d="M20 28h42M20 38h28" className="stroke-current" />
      <rect x="86" y="14" width="30" height="20" rx="4" className="fill-current" />
      <rect x="86" y="42" width="30" height="20" rx="4" className="fill-none stroke-current" />
    </>
  ),
  test: (
    <>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} x={10 + i * 16} y="20" width="10" height="36" rx="3" className={i === 2 ? "fill-bad" : "fill-current"} />
      ))}
      <path d="M47 64v8M41 72h12" className="stroke-bad" />
    </>
  ),
  improve: (
    <>
      <path d="M10 68h104" className="stroke-current" />
      <rect x="18" y="48" width="14" height="20" rx="3" className="fill-current opacity-30" />
      <rect x="44" y="38" width="14" height="30" rx="3" className="fill-current opacity-50" />
      <rect x="70" y="28" width="14" height="40" rx="3" className="fill-current opacity-70" />
      <rect x="96" y="14" width="14" height="54" rx="3" className="fill-current" />
    </>
  ),
  connect: (
    <>
      <rect x="8" y="22" width="38" height="36" rx="6" className="fill-none stroke-current" />
      <rect x="78" y="22" width="38" height="36" rx="6" className="fill-current" />
      <path d="M50 40h24m-6-6 6 6-6 6" className="fill-none stroke-current" />
      <path d="m19 34-6 6 6 6m16-12 6 6-6 6" className="fill-none stroke-current" />
    </>
  ),
};

export function Art({ name, className = "h-24" }: { name: ArtName; className?: string }) {
  return (
    <svg viewBox="0 0 124 80" aria-hidden="true" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {drawings[name]}
    </svg>
  );
}
