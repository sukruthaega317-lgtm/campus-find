interface CampusLogoProps {
  inverted?: boolean;
  compact?: boolean;
}

export function CampusLogo({ inverted = false, compact = false }: CampusLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="8"
          fill={inverted ? '#2563EB' : '#142B4A'}
        />
        <path
          d="M16 6.5C11.86 6.5 8.5 9.86 8.5 14C8.5 19.35 16 25.5 16 25.5C16 25.5 23.5 19.35 23.5 14C23.5 9.86 20.14 6.5 16 6.5Z"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx="16"
          cy="14"
          r="2.75"
          fill={inverted ? '#FFFFFF' : '#60A5FA'}
        />
      </svg>
      {!compact && (
        <span
          className={`text-[18px] font-bold tracking-tight whitespace-nowrap ${
            inverted ? 'text-white' : 'text-[#142B4A]'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Campus<span className={inverted ? 'text-blue-200' : 'text-[#2563EB]'}>Find</span>
        </span>
      )}
    </span>
  );
}
