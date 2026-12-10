export function BallMark({ size = 30, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`ball-mark ${className}`}
    >
      <circle cx="16" cy="16" r="14.5" fill="var(--ball-fill, #d9f24f)" stroke="var(--ball-stroke, #14351f)" strokeWidth="2.2" />
      <path
        d="M4.5 8.5c4 3.2 6 6.7 6 10.5s-2 6.2-6 8"
        stroke="var(--ball-stroke, #14351f)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M27.5 8.5c-4 3.2-6 6.7-6 10.5s2 6.2 6 8"
        stroke="var(--ball-stroke, #14351f)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CourtMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 240" fill="none" aria-hidden="true" className={className} preserveAspectRatio="xMidYMid slice">
      {/* outer boundary: baselines + doubles sidelines */}
      <rect x="12" y="22" width="336" height="196" stroke="currentColor" strokeWidth="3.5" />
      {/* singles sidelines */}
      <line x1="12" y1="50" x2="348" y2="50" stroke="currentColor" strokeWidth="2.5" />
      <line x1="12" y1="190" x2="348" y2="190" stroke="currentColor" strokeWidth="2.5" />
      {/* service lines */}
      <line x1="116" y1="50" x2="116" y2="190" stroke="currentColor" strokeWidth="2.5" />
      <line x1="244" y1="50" x2="244" y2="190" stroke="currentColor" strokeWidth="2.5" />
      {/* center service line */}
      <line x1="116" y1="120" x2="244" y2="120" stroke="currentColor" strokeWidth="2.5" />
      {/* center marks on baselines */}
      <line x1="180" y1="22" x2="180" y2="32" stroke="currentColor" strokeWidth="2.5" />
      <line x1="180" y1="208" x2="180" y2="218" stroke="currentColor" strokeWidth="2.5" />
      {/* net */}
      <line x1="180" y1="10" x2="180" y2="230" stroke="currentColor" strokeWidth="5" />
    </svg>
  );
}
