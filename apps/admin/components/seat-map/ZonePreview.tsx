'use client';

import { sectionZoneKey, shapePoints, type SaleZone, type SeatMapData } from '@boletera/shared';

/**
 * Vista previa del mapa de zonas para el panel: butacas como puntos, zonas de pie con su contorno,
 * escenario y nombre de cada zona. Mismo dibujo que el plano de la tienda, a cualquier escala.
 */
export function ZonePreview({ map, zones }: { map: SeatMapData; zones: SaleZone[] }) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const sec of map.sections) {
    for (const s of sec.seats) {
      xs.push(s.x);
      ys.push(s.y);
    }
    for (const [x, y] of shapePoints(sec)) {
      xs.push(x);
      ys.push(y);
    }
  }
  const st = map.venue?.stage as { x: number; y: number; width: number; depth?: number; kind?: string } | undefined;
  const stDepth = st ? (st.depth ?? st.width * 0.28) : 0;
  if (st) {
    xs.push(st.x, st.x + st.width);
    ys.push(st.y, st.y + stDepth);
  }
  if (!xs.length) return null;
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const pad = Math.max(w, h) * 0.05;
  const unit = Math.max(w, h) / 100;
  const font = Math.max(unit * 3.2, 8);
  const dot = seatRadius(map);
  const byZone = new Map(zones.map((z) => [z.zone, z]));

  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${w + pad * 2} ${h + pad * 2}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Vista previa del mapa de zonas"
      style={{ display: 'block', width: '100%', height: '100%', minHeight: '16rem', background: '#0a0b0d' }}
    >
      {st ? (
        <g>
          <rect x={st.x} y={st.y} width={st.width} height={stDepth} rx={unit} fill="#d5dae1" />
          <text
            x={st.x + st.width / 2}
            y={st.y + stDepth / 2}
            fontSize={Math.min(font, st.width / 7)}
            fontWeight={800}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#0a0b0d"
            letterSpacing="0.14em"
          >
            {st.kind === 'field' ? 'CANCHA' : 'ESCENARIO'}
          </text>
        </g>
      ) : null}
      {map.sections.map((sec) => {
        const z = byZone.get(sectionZoneKey(sec.slug));
        const color = z?.color ?? sec.color;
        return sec.seats.length ? (
          <g key={sec.slug} fill={color}>
            {sec.seats.map((s) => (
              <circle key={s.id} cx={s.x} cy={s.y} r={dot} />
            ))}
          </g>
        ) : (
          <polygon
            key={sec.slug}
            points={shapePoints(sec).map((p) => p.join(',')).join(' ')}
            fill={color}
            fillOpacity={0.7}
            stroke={color}
            strokeWidth={unit * 0.3}
          />
        );
      })}
      {zones.map((z) => {
        const parts = map.sections.filter((s) => sectionZoneKey(s.slug) === z.zone);
        const big = parts.reduce<(typeof parts)[number] | null>((a, b) => (!a || b.seats.length > a.seats.length ? b : a), null);
        const pts = big ? (big.seats.length ? big.seats.map((s) => [s.x, s.y] as [number, number]) : shapePoints(big)) : [];
        const cx = pts.length ? pts.reduce((n, p) => n + p[0], 0) / pts.length : z.center.x;
        const cy = pts.length ? pts.reduce((n, p) => n + p[1], 0) / pts.length : z.center.y;
        return (
          <text
            key={z.zone}
            x={cx}
            y={cy}
            fontSize={font}
            fontWeight={800}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#fff"
            stroke="rgba(0,0,0,.6)"
            strokeWidth={font * 0.18}
            paintOrder="stroke"
          >
            {z.name}
          </text>
        );
      })}
    </svg>
  );
}

function seatRadius(map: SeatMapData): number {
  const seats = map.sections.flatMap((s) => s.seats).slice(0, 400);
  if (seats.length < 2) return 6;
  const d: number[] = [];
  for (let i = 0; i < seats.length; i += 7) {
    let best = Infinity;
    for (const o of seats) {
      if (o === seats[i]) continue;
      const dist = Math.hypot(o.x - seats[i]!.x, o.y - seats[i]!.y);
      if (dist > 0.5 && dist < best) best = dist;
    }
    if (Number.isFinite(best)) d.push(best);
  }
  d.sort((a, b) => a - b);
  return (d[Math.floor(d.length / 2)] ?? 15) * 0.4;
}
