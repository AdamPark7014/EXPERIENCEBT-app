'use client';

import { useMemo } from 'react';
import type { SeatMapData } from '@boletera/shared';
import styles from './ai-studio.module.scss';

/** Vista 2D ligera del mapa generado (SVG), con escenario y color por sección. */
export function MapPreview({ mapData }: { mapData: SeatMapData }) {
  const view = mapData.viewport ?? { minX: 0, minY: 0, width: 900, height: 600 };
  const minX = view.minX ?? 0;
  const minY = view.minY ?? 0;
  const seats = useMemo(
    () =>
      mapData.sections.flatMap((s) =>
        s.seats.map((seat) => ({ x: seat.x, y: seat.y, color: s.color, key: `${s.slug}-${seat.id}` })),
      ),
    [mapData],
  );
  const r = seats.length > 6000 ? 3 : seats.length > 2000 ? 4 : 6;
  const stage = mapData.venue?.stage;
  const labels = mapData.sections
    .filter((s) => s.seats.length)
    .map((s) => {
      const xs = s.seats.map((p) => p.x);
      const ys = s.seats.map((p) => p.y);
      return {
        slug: s.slug,
        name: s.name,
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: Math.min(...ys) - 14,
      };
    });

  return (
    <svg
      className={styles.preview}
      viewBox={`${minX} ${minY} ${view.width} ${view.height}`}
      role="img"
      aria-label="Vista previa del mapa de asientos"
      preserveAspectRatio="xMidYMid meet"
    >
      {stage ? (
        <g>
          <rect x={stage.x} y={stage.y} width={stage.width} height={36} rx={8} fill="#2a2f3a" />
          <text
            x={stage.x + stage.width / 2}
            y={stage.y + 23}
            textAnchor="middle"
            fontSize={14}
            fontWeight={700}
            fill="#e5e7eb"
            letterSpacing={3}
          >
            ESCENARIO
          </text>
        </g>
      ) : null}
      {seats.map((s) => (
        <circle key={s.key} cx={s.x} cy={s.y} r={r} fill={s.color} />
      ))}
      {labels.map((l) => (
        <text key={l.slug} x={l.x} y={l.y} textAnchor="middle" fontSize={13} fontWeight={600} fill="#f3f4f6">
          {l.name}
        </text>
      ))}
    </svg>
  );
}
