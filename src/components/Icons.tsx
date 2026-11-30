const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true
}

export const BackIcon = () => (
  <svg {...base}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
)

export const ChevronIcon = ({ className = 'chevron' }: { className?: string }) => (
  <svg {...base} className={className}>
    <path d="M9 5l7 7-7 7" />
  </svg>
)

export const CheckIcon = () => (
  <svg {...base} strokeWidth={2.4}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

export const PrevIcon = BackIcon
export const NextIcon = () => (
  <svg {...base}>
    <path d="M9 5l7 7-7 7" />
  </svg>
)

export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 56 56" className={className} aria-hidden>
    <circle cx="28" cy="28" r="22" fill="none" stroke="var(--linea)" strokeWidth="3" />
    <path d="M28 6 A22 22 0 0 1 50 28" fill="none" stroke="var(--lago)" strokeWidth="3" strokeLinecap="round" />
    <circle cx="22" cy="30" r="4" fill="var(--pizarra)" />
    <circle cx="34" cy="30" r="4" fill="var(--musgo)" />
  </svg>
)
