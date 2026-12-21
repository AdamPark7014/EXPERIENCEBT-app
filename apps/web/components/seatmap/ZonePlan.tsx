import { offerForSection, shapePoints, type SaleZone, type SeatMapData } from '@boletera/shared';
import styles from './ZonePlan.module.scss';

/**
 * Plano 2D de zonas (SVG, sin JavaScript): cada zona es una liga a su compra. Es la vista que
 * llega con el HTML (sin saltos al cargar), la de respaldo sin WebGL y la que leen los lectores
 * de pantalla. La escena 3D se monta encima cuando el navegador puede.
 */
export function ZonePlan({
  map,
  zones,
  activeZone,
  onHoverZone,
  className,
}: {
  map: SeatMapData;
  zones: SaleZone[];
  activeZone?: string | null;
  onHoverZone?: (zone: string | null) => void;
  className?: string;
}) {
  const box = planBox(map, zones);
  // Misma regla que arma las zonas de venta: el boleto puede decir «VIP» y la sección del mapa «vip».
  const ofertas = zones.map((z) => ({ id: z.offerId, zone: z.zone, name: z.name, basePrice: z.price }));
  const stage = map.venue?.stage;
  const unit = Math.max(box.width, box.height) / 100;
  const font = Math.max(unit * 3.4, 10);
  const dot = seatRadius(map);
  const midX = stage ? stage.x + stage.width / 2 : box.minX + box.width / 2;
  const field = (stage as { kind?: string } | undefined)?.kind === 'field';
  const stageW = stage?.width ?? 0;
  const stageFont = Math.min(font, stageW / 7);
  return (
    <svg
      className={`${styles.plan} ${className ?? ''}`}
      viewBox={`${box.minX} ${box.minY} ${box.width} ${box.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label="Plano de zonas del recinto"
    >
      {stage ? (
        <g aria-hidden="true">
          <rect
            className={styles.stage}
            data-field={field || undefined}
            x={stage.x}
            y={stage.y}
            width={stage.width}
            height={(stage as { depth?: number }).depth ?? stage.width * 0.28}
            rx={unit * 0.8}
          />
          <text
            className={styles.stageLabel}
            data-field={field || undefined}
            x={stage.x + stage.width / 2}
            y={stage.y + ((stage as { depth?: number }).depth ?? stage.width * 0.28) / 2}
            fontSize={stageFont}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {field ? 'CANCHA' : 'ESCENARIO'}
          </text>
        </g>
      ) : null}
      {zones.map((z) => {
        const label = `${z.name}${z.soldOut ? ', agotado' : `, desde $${z.price.toLocaleString('es-MX')}`}`;
        const dim = activeZone && activeZone !== z.zone;
        // Tramos de la zona: butacas como puntos (dibujo fiel, aunque la zona sea un arco) o el
        // contorno de una zona de pie. El rótulo va en el tramo más centrado (y más al frente de la
        // hoja si empatan) y nunca se sale del dibujo.
        const parts = map.sections.filter(
          (sec) => offerForSection(sec, ofertas)?.id === z.offerId,
        );
        const lejos = (p: { x: number; y: number }) => Math.round((Math.abs(p.x - midX) * 12) / box.width) * 1e6 - p.y;
        const labelAt = parts.map(centerOf).sort((a, b) => lejos(a) - lejos(b))[0] ?? z.center;
        const half = z.name.length * font * 0.32;
        const labelX = Math.min(Math.max(labelAt.x, box.minX + half), box.minX + box.width - half);
        const body = (
          <g
            className={styles.zone}
            data-active={activeZone === z.zone || undefined}
            data-dim={dim || undefined}
            data-soldout={z.soldOut || undefined}
            style={{ ['--zone' as string]: z.color }}
          >
            {parts.map((sec) =>
              sec.seats.length ? (
                <g key={sec.slug} className={styles.seats}>
                  {sec.seats.map((seat) => (
                    <circle key={seat.id} cx={seat.x} cy={seat.y} r={dot} />
                  ))}
                </g>
              ) : (
                <polygon
                  key={sec.slug}
                  points={shapePoints(sec).map((p) => p.join(',')).join(' ')}
                  strokeWidth={unit * 0.35}
                />
              ),
            )}
            <text
              x={labelX}
              y={labelAt.y}
              fontSize={font}
              textAnchor="middle"
              dominantBaseline="central"
              aria-hidden="true"
            >
              {z.name}
            </text>
          </g>
        );
        return z.soldOut ? (
          <g key={z.zone} aria-label={label} role="img">
            {body}
          </g>
        ) : (
          <a
            key={z.zone}
            href={z.href}
            aria-label={label}
            onMouseEnter={onHoverZone ? () => onHoverZone(z.zone) : undefined}
            onMouseLeave={onHoverZone ? () => onHoverZone(null) : undefined}
            onFocus={onHoverZone ? () => onHoverZone(z.zone) : undefined}
            onBlur={onHoverZone ? () => onHoverZone(null) : undefined}
          >
            {body}
          </a>
        );
      })}
    </svg>
  );
}

/** Encuadre: zonas + escenario con un margen. */
function planBox(map: SeatMapData, zones: SaleZone[]) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const z of zones)
    for (const pts of z.outlines)
      for (const [x, y] of pts) {
        xs.push(x);
        ys.push(y);
      }
  const st = map.venue?.stage as { x: number; y: number; width: number; depth?: number } | undefined;
  if (st) {
    xs.push(st.x, st.x + st.width);
    ys.push(st.y, st.y + (st.depth ?? st.width * 0.28));
  }
  if (!xs.length) return map.viewport ? { minX: map.viewport.minX ?? 0, minY: map.viewport.minY ?? 0, width: map.viewport.width, height: map.viewport.height } : { minX: 0, minY: 0, width: 100, height: 100 };
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = Math.max(maxX - minX, maxY - minY) * 0.05;
  return { minX: minX - pad, minY: minY - pad, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 };
}

function centerOf(sec: { seats: Array<{ x: number; y: number }>; shape?: unknown }) {
  const pts = sec.seats.length ? sec.seats.map((p) => [p.x, p.y] as [number, number]) : shapePoints(sec as never);
  const x = pts.reduce((n, p) => n + p[0], 0) / Math.max(1, pts.length);
  const y = pts.reduce((n, p) => n + p[1], 0) / Math.max(1, pts.length);
  return { x, y };
}

/** Radio de punto: ~40 % del paso entre butacas vecinas (de una muestra). */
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
