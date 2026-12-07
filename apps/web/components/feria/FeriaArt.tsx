import type { CSSProperties } from 'react';
import styles from './FeriaHome.module.scss';

/**
 * Ilustración propia de la noche de feria (SVG y CSS, sin imágenes externas):
 * no usa el logotipo ni el arte oficial de la Feria de Puebla.
 */

const CABINS = 12;
const BULBS = 36;
const PALETTE = ['#ff3fa4', '#ffb000', '#2fd3c5', '#7b8cff', '#fff6e5'];

/** Rueda de la fortuna iluminada. `compact` = marca del menú, sin animación. */
export function FerrisWheel({ compact = false }: { compact?: boolean }) {
  const cx = 200;
  const cy = 200;
  const r = 160;
  return (
    <svg
      viewBox="0 0 400 440"
      className={compact ? styles.wheelCompact : styles.wheel}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="feria-hub" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff6e5" />
          <stop offset="100%" stopColor="#ffb000" />
        </radialGradient>
      </defs>
      {/* Patas */}
      <path
        d={`M${cx} ${cy} L${cx - 110} 432 M${cx} ${cy} L${cx + 110} 432 M${cx - 130} 432 H${cx + 130}`}
        stroke="#3b2a78"
        strokeWidth={compact ? 18 : 8}
        strokeLinecap="round"
        fill="none"
      />
      <g className={compact ? undefined : styles.wheelSpin} style={{ transformOrigin: `${cx}px ${cy}px` }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#ff3fa4" strokeWidth={compact ? 22 : 5} />
        {!compact && <circle cx={cx} cy={cy} r={r - 18} fill="none" stroke="#7b8cff" strokeWidth="2" opacity="0.6" />}
        {Array.from({ length: CABINS }, (_, i) => {
          const a = (i / CABINS) * Math.PI * 2;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          return (
            <line
              key={`s${i}`}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="#fff6e5"
              strokeOpacity={compact ? 1 : 0.35}
              strokeWidth={compact ? 10 : 1.5}
            />
          );
        })}
        {!compact &&
          Array.from({ length: BULBS }, (_, i) => {
            const a = (i / BULBS) * Math.PI * 2;
            return (
              <circle
                key={`b${i}`}
                className={styles.bulb}
                cx={cx + Math.cos(a) * r}
                cy={cy + Math.sin(a) * r}
                r="3.2"
                fill={PALETTE[i % PALETTE.length]}
                style={{ animationDelay: `${(i % 6) * 0.25}s` } as CSSProperties}
              />
            );
          })}
        {Array.from({ length: CABINS }, (_, i) => {
          const a = (i / CABINS) * Math.PI * 2;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          return (
            <g key={`c${i}`} transform={`translate(${x} ${y})`}>
              <g className={compact ? undefined : styles.cabin}>
                <rect
                  x={compact ? -20 : -13}
                  y={compact ? 0 : 2}
                  width={compact ? 40 : 26}
                  height={compact ? 32 : 20}
                  rx={compact ? 10 : 6}
                  fill={PALETTE[i % 4]}
                />
              </g>
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={compact ? 30 : 16} fill="url(#feria-hub)" />
      </g>
    </svg>
  );
}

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
                '--flag': PALETTE[i % PALETTE.length],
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

const BURSTS = [
  { x: '14%', y: '22%', c: '#ff3fa4', d: '0s', s: 1 },
  { x: '78%', y: '16%', c: '#ffb000', d: '1.4s', s: 1.2 },
  { x: '62%', y: '38%', c: '#2fd3c5', d: '2.6s', s: 0.8 },
  { x: '30%', y: '10%', c: '#7b8cff', d: '3.5s', s: 0.9 },
  { x: '90%', y: '44%', c: '#fff6e5', d: '4.4s', s: 0.7 },
];

/** Fuegos artificiales en CSS: 16 chispas por estallido, en bucle. */
export function Fireworks() {
  return (
    <div className={styles.fireworks} aria-hidden="true">
      {BURSTS.map((b, i) => (
        <span
          key={i}
          className={styles.burst}
          style={
            { left: b.x, top: b.y, '--c': b.c, '--delay': b.d, '--scale': b.s } as CSSProperties
          }
        >
          {Array.from({ length: 16 }, (_, k) => (
            <i key={k} style={{ '--a': `${k * 22.5}deg` } as CSSProperties} />
          ))}
        </span>
      ))}
    </div>
  );
}

const CONFETTI = ['#e6007e', '#1f2a5c', '#00a99d', '#3dae2b', '#5b2a86', '#ffffff'];

/** Confeti que cae despacio sobre el panel amarillo. */
export function Confetti() {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <i
          key={i}
          style={
            {
              left: `${(i * 37) % 100}%`,
              '--c': CONFETTI[i % CONFETTI.length],
              '--d': `${7 + (i % 5) * 1.3}s`,
              '--delay': `${-(i * 0.9)}s`,
              '--r': `${(i * 47) % 360}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
