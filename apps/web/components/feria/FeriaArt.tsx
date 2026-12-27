import type { CSSProperties } from 'react';
import styles from './FeriaHome.module.scss';

/**
 * Adornos propios de la feria (SVG y CSS, sin imágenes externas):
 * no usa el logotipo ni el arte oficial de la Feria de Puebla.
 */

// Sobre el amarillo de la portada: sin la bandera amarilla, que no se veía.
const BANDERAS = ['#e6007e', '#5b2a86', '#00a99d', '#fff6e5', '#1f2a5c'];

/** Guirnalda de papel picado. Cada bandera se recorta con un patrón propio. */
export function PapelPicado({ className }: { className?: string }) {
  const flags = 14;
  return (
    <div className={`${styles.picado} ${className ?? ''}`} aria-hidden="true">
      <svg viewBox={`0 0 ${flags * 80} 120`} preserveAspectRatio="none" focusable="false">
        <path d={`M0 6 Q ${flags * 40} 30 ${flags * 80} 6`} stroke="#fff6e5" strokeOpacity="0.5" fill="none" />
      </svg>
      <ul>
        {Array.from({ length: flags }, (_, i) => (
          <li
            key={i}
            style={
              {
                '--flag': BANDERAS[i % BANDERAS.length],
                '--sway': `${2.6 + (i % 3) * 0.4}s`,
                '--drop': `${Math.sin((i / (flags - 1)) * Math.PI) * 18}px`,
              } as CSSProperties
            }
          >
            <svg viewBox="0 0 60 72" focusable="false">
              <path
                fillRule="evenodd"
                d="M0 0H60V58L55 66 50 58 45 66 40 58 35 66 30 58 25 66 20 58 15 66 10 58 5 66 0 58Z M25.5 30.0a4.5 4.5 0 1 0 9.0 0a4.5 4.5 0 1 0 -9.0 0Z M38.3 30.0a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M34.9 38.1a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M26.8 41.5a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M18.7 38.1a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M15.3 30.0a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M18.7 21.9a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M26.8 18.5a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M34.9 21.9a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z M6 6l3 4-3 4-3-4Z M14 6l3 4-3 4-3-4Z M22 6l3 4-3 4-3-4Z M30 6l3 4-3 4-3-4Z M38 6l3 4-3 4-3-4Z M46 6l3 4-3 4-3-4Z M54 6l3 4-3 4-3-4Z M5.6 48.0a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0Z M49.6 48.0a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0Z M20 49h20v3H20Z"
                fill="var(--flag)"
              />
            </svg>
          </li>
        ))}
      </ul>
    </div>
  );
}
