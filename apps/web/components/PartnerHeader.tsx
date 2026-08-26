import styles from './PartnerHeader.module.scss';

/** Equal visual height for FICTI + Tech Capital (Getzy brief). */
const LOGO_SIZE = 72;

type PartnerHeaderProps = {
  className?: string;
};

export function PartnerHeader({ className }: PartnerHeaderProps) {
  return (
    <div
      className={[styles.row, className].filter(Boolean).join(' ')}
      aria-label="Marcas del evento"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.logo}
        src="/brand/ficti-logo.png"
        alt="FICTI — Feria de Industrias Creativas, Tecnología e Impresión"
        height={LOGO_SIZE}
        width={Math.round(LOGO_SIZE * 2.2)}
        onError={(e) => {
          const img = e.currentTarget;
          if (!img.src.includes('ficti-logo.svg')) {
            img.src = '/brand/ficti-logo.svg';
          }
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.logo}
        src="/brand/tech-capital-logo.png"
        alt="Tech Capital Puebla 2026"
        height={LOGO_SIZE}
        width={Math.round(LOGO_SIZE * 2.2)}
        onError={(e) => {
          const img = e.currentTarget;
          if (!img.src.includes('tech-capital-logo.svg')) {
            img.src = '/brand/tech-capital-logo.svg';
          }
        }}
      />
    </div>
  );
}
