'use client';

import type { PlanReadOverlay as Read } from '@/lib/queries/ai-studio';
import styles from './ai-studio.module.scss';

const TONES = ['#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#8b5cf6', '#14b8a6', '#ef4444', '#eab308'];

/**
 * El plano que subió el admin con los contornos que leyó la IA encima: así se ve de un vistazo
 * si tomó bien cada zona antes de guardar.
 */
export function PlanReadOverlay({ image, read }: { image: string; read: Read }) {
  return (
    <figure className={styles.overlay}>
      <div className={styles.overlayFrame}>
        <img src={image} alt="Tu plano" />
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
          <rect
            x={read.stage.x}
            y={read.stage.y}
            width={read.stage.width}
            height={read.stage.height}
            fill="rgba(255,255,255,0.18)"
            stroke="#ffffff"
            strokeWidth={3}
            strokeDasharray="10 6"
            vectorEffect="non-scaling-stroke"
          />
          {read.zones.map((z, i) => (
            <polygon
              key={`${z.name}-${i}`}
              points={z.points.map((p) => p.join(',')).join(' ')}
              fill={TONES[i % TONES.length]}
              fillOpacity={0.28}
              stroke={TONES[i % TONES.length]}
              strokeWidth={2.5}
              strokeDasharray={z.seated ? undefined : '8 5'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
      <figcaption>
        <ul className={styles.overlayKey}>
          {read.zones.map((z, i) => (
            <li key={`${z.name}-${i}`}>
              <span className={styles.dot} style={{ background: TONES[i % TONES.length] }} />
              {z.name}
              {!z.seated ? <em> · de pie</em> : null}
              {z.level > 0 ? <em> · nivel {z.level + 1}</em> : null}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
