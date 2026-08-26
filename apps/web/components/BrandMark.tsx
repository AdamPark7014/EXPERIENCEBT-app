'use client';

type BrandMarkProps = {
  className?: string;
  /** When false, renders mark + text wordmark instead of the full logo image. */
  showWordmark?: boolean;
  size?: number;
};

/** Prefer official Grupo Papelero lockup; SVG remains as fallback. */
const LOGO_PNG = '/brand/gabor-logo.png';
const LOGO_SVG = '/brand/gabor-logo.svg';

export function BrandMark({
  className,
  showWordmark = true,
  size = 64,
}: BrandMarkProps) {
  if (showWordmark) {
    return (
      <span
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          lineHeight: 1,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={LOGO_PNG}
          alt="Gutierrez Grupo Papelero"
          height={size}
          width={Math.round(size * 3.2)}
          style={{ height: size, width: 'auto', maxWidth: 'min(320px, 70vw)' }}
          onError={(e) => {
            const img = e.currentTarget;
            if (img.src.includes('gabor-logo.png')) {
              img.src = LOGO_SVG;
              img.width = Math.round(size * 4.375);
            }
          }}
        />
      </span>
    );
  }

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.65rem',
        lineHeight: 1,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={LOGO_PNG}
        alt=""
        height={size}
        width={size}
        aria-hidden
        style={{ height: size, width: 'auto' }}
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src.includes('gabor-logo.png')) {
            img.src = LOGO_SVG;
          }
        }}
      />
      <span
        style={{
          fontFamily: 'var(--font-sans)',
          fontWeight: 700,
          fontSize: '1.15rem',
          letterSpacing: '0.18em',
          color: 'var(--ink)',
        }}
      >
        GABOR
      </span>
    </span>
  );
}
