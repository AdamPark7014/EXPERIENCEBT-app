'use client';

import { useMemo } from 'react';
import type { SeatMapData } from '@boletera/shared';
import styles from './ai-studio.module.scss';

type Pt = [number, number];

function shapeOf(section: SeatMapData['sections'][number]): Pt[] {
  const pts = (section.shape as { points?: unknown } | undefined)?.points;
  return Array.isArray(pts) ? (pts.filter((p) => Array.isArray(p) && p.length >= 2) as Pt[]) : [];
}

// Con reduce y no Math.min(...v): una zona grande trae miles de butacas.
const least = (v: number[]) => v.reduce((a, b) => Math.min(a, b));
const most = (v: number[]) => v.reduce((a, b) => Math.max(a, b));

/** Vista 2D ligera del mapa generado (SVG): escenario, butacas por color y zonas de pie con su contorno. */
export function MapPreview({ mapData }: { mapData: SeatMapData }) {
  const view = mapData.viewport ?? { minX: 0, minY: 0, width: 900, height: 600 };
  const minX = view.minX ?? 0;
  const minY = view.minY ?? 0;
  // Los mapas a escala real son mucho más grandes en unidades: el texto y los puntos crecen con ellos.
  const unit = Math.max(1, view.width / 900);
  const seats = useMemo(
    () =>
      mapData.sections.flatMap((s) =>
        s.seats.map((seat) => ({ x: seat.x, y: seat.y, color: s.color, key: `${s.slug}-${seat.id}` })),
      ),
    [mapData],
  );
  const base = seats.length > 6000 ? 3 : seats.length > 2000 ? 4 : 6;
  const r = Math.min(base * unit, 9);
  const stage = mapData.venue?.stage as
    | { x: number; y: number; width: number; depth?: number; kind?: string }
    | undefined;
  const stageH = stage?.depth && stage.depth > 0 ? stage.depth : 36 * unit;
  const fs = 18 * unit;
  const zones = mapData.sections
    .map((s) => ({ s, pts: shapeOf(s) }))
    .filter((z) => z.s.seats.length === 0 && z.pts.length >= 3);
  const labels = mapData.sections
    .map((s) => {
      if (s.seats.length) {
        const xs = s.seats.map((p) => p.x);
        const ys = s.seats.map((p) => p.y);
        return { slug: s.slug, name: s.name, x: (least(xs) + most(xs)) / 2, y: least(ys) - fs };
      }
      const pts = shapeOf(s);
      if (pts.length < 3) return null;
      const x = pts.reduce((n, p) => n + p[0], 0) / pts.length;
      const y = pts.reduce((n, p) => n + p[1], 0) / pts.length;
      return { slug: s.slug, name: s.name, x, y };
    })
    .filter((l): l is { slug: string; name: string; x: number; y: number } => Boolean(l))
    // Una zona partida en muchos bloques lleva un solo letrero, en el bloque más cercano a su centro.
    .filter((l, _, all) => {
      const same = all.filter((o) => o.name === l.name);
      const cx = same.reduce((n, o) => n + o.x, 0) / same.length;
      const cy = same.reduce((n, o) => n + o.y, 0) / same.length;
      const far = (o: { x: number; y: number }) => Math.hypot(o.x - cx, o.y - cy);
      return same.reduce((a, b) => (far(b) < far(a) ? b : a)) === l;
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
          <rect x={stage.x} y={stage.y} width={stage.width} height={stageH} rx={8 * unit} fill="#2a2f3a" />
          <text
            x={stage.x + stage.width / 2}
            y={stage.y + stageH / 2 + fs * 0.4}
            textAnchor="middle"
            fontSize={fs}
            fontWeight={700}
            fill="#e5e7eb"
            letterSpacing={3 * unit}
          >
            {stage.kind === 'field' ? 'CANCHA' : 'ESCENARIO'}
          </text>
        </g>
      ) : null}
      {zones.map(({ s, pts }) => (
        <polygon
          key={s.slug}
          points={pts.map((p) => p.join(',')).join(' ')}
          fill={s.color}
          fillOpacity={0.35}
          stroke={s.color}
          strokeWidth={2 * unit}
        />
      ))}
      {/* Filo claro: una zona de color oscuro se perdía sobre el fondo. */}
      <g stroke="rgba(255,255,255,0.55)" strokeWidth={r * 0.16}>
        {seats.map((s) => (
          <circle key={s.key} cx={s.x} cy={s.y} r={r} fill={s.color} />
        ))}
      </g>
      {labels.map((l) => (
        <text key={l.slug} className={styles.mapLabel} x={l.x} y={l.y} textAnchor="middle" fontSize={fs} fontWeight={600} fill="#f3f4f6" stroke="#0f1115" strokeWidth={fs * 0.3} paintOrder="stroke">
          {l.name}
        </text>
      ))}
    </svg>
  );
}
