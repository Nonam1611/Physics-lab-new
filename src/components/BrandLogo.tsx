interface BrandLogoProps {
  variant: 'physics' | 'chemistry' | 'biology';
  className?: string;
}

export function BrandLogo({ variant, className = 'h-8 w-8' }: BrandLogoProps) {
  const isChem = variant === 'chemistry';
  const isBio = variant === 'biology';

  if (isBio) {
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
          fill="#040916"
          stroke="#10B981"
          strokeOpacity={0.55}
          strokeWidth="1.2"
        />
        <path
          d="M11 8C11 14 25 14 25 18C25 22 11 22 11 28"
          stroke="#34D399"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M25 8C25 14 11 14 11 18C11 22 25 22 25 28"
          stroke="#22D3EE"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line x1="13" y1="11" x2="23" y2="11" stroke="#A7F3D0" strokeWidth="1.2" />
        <line x1="14" y1="18" x2="22" y2="18" stroke="#67E8F9" strokeWidth="1.2" />
        <line x1="13" y1="25" x2="23" y2="25" stroke="#A7F3D0" strokeWidth="1.2" />
      </svg>
    );
  }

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
