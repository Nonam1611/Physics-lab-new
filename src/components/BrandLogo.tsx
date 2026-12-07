interface BrandLogoProps {
  variant: 'physics' | 'chemistry';
  className?: string;
}

export function BrandLogo({ variant, className = 'h-8 w-8' }: BrandLogoProps) {
  const isChem = variant === 'chemistry';
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="9"
        fill={isChem ? '#040916' : '#0F172A'}
        stroke={isChem ? '#22D3EE' : '#38BDF8'}
        strokeOpacity={isChem ? 0.45 : 0.3}
        strokeWidth="1.2"
      />
      <ellipse
        cx="18"
        cy="18"
        rx="12"
        ry="4.8"
        transform="rotate(32 18 18)"
        stroke={isChem ? '#22D3EE' : '#38BDF8'}
        strokeWidth="1.5"
      />
      <ellipse
        cx="18"
        cy="18"
        rx="12"
        ry="4.8"
        transform="rotate(-32 18 18)"
        stroke={isChem ? '#06B6D4' : '#60A5FA'}
        strokeWidth="1.5"
      />
      <ellipse
        cx="18"
        cy="18"
        rx="12"
        ry="4.8"
        transform="rotate(90 18 18)"
        stroke={isChem ? '#67E8F9' : '#93C5FD'}
        strokeOpacity="0.65"
        strokeWidth="1.2"
      />
      {!isChem && (
        <path
          d="M9.5 24.5C13.5 14 22.5 14 26.5 24.5"
          stroke="#F8FAFC"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeDasharray="1.8 2"
        />
      )}
      <circle cx="18" cy="18" r="2.8" fill={isChem ? '#22D3EE' : '#38BDF8'} />
      <circle cx="18" cy="18" r="1.2" fill="#ECFEFF" />
    </svg>
  );
}
