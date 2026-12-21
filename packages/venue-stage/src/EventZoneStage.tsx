'use client';

import { useCallback, useMemo, type CSSProperties, type MutableRefObject } from 'react';
import { offerForSection, sectionZoneKey, type SaleZone, type SeatMapData } from '@boletera/shared';
import { Venue3DViewer, type Seat3D, type Venue3DCameraHandle } from './Venue3DViewer';
import type { GaZone3D } from './StandingCrowd';
import { applyStageTheme } from './theme';
import { Recinto3D } from './recintos/Recinto3D';

export interface EventZoneStageProps {
  map: SeatMapData;
  /** Zonas vendibles (`saleZonesFromMap`): solo esas se pintan como compra. */
  zones: SaleZone[];
  /** Color de marca del evento (hex). Sin él, plata de ExperienceBT. */
  accent?: string | null;
  /** Texto de la cinta LED del recinto (nombre corto del evento). */
  sign?: string | null;
  /** Alto fijo; sin él la escena llena la caja que la contiene. */
  height?: number;
  className?: string;
  /** Tocar una butaca o el piso de una zona de pie elige su zona. */
  onPickZone?: (zone: SaleZone) => void;
  /** Mando de la cámara para los botones de la tienda (girar, acercar, vista inicial). */
  cameraRef?: MutableRefObject<Venue3DCameraHandle | null>;
  /** La persona movió la cámara. */
  onUserInteract?: () => void;
  /**
   * Zona (`zone.zone`) desde la que se ve el escenario: la cámara se sienta a media zona, a la altura
   * de los ojos. `null` = vista de la sala.
   */
  viewFrom?: string | null;
  /** Arte del evento para la pantalla del escenario (URL o data:). */
  cartel?: string | null;
  /** Butaca exacta desde la que se ve el escenario (id del mapa). Manda sobre `viewFrom`. */
  viewSeat?: string | null;
}

/**
 * Escena 3D de compra por zonas: el recinto del evento con su escenario, gente en las zonas de pie y
 * butacas del color de cada zona. Cada toque devuelve la zona (no un asiento): la compra sigue en
 * `zone.href`. Las barras del visor se apagan; la tienda dibuja su propia leyenda accesible.
 */
export function EventZoneStage(props: EventZoneStageProps) {
  // Recinto de plantilla: escena propia. Los demás mapas siguen con el visor de siempre.
  const ficha = props.map.venue?.plantilla;
  return ficha ? <EscenaRecinto {...props} /> : <EscenaPlano {...props} />;
}

function EscenaRecinto({ map, zones, accent, sign, cartel, height, className, onPickZone, cameraRef, onUserInteract, viewFrom, viewSeat }: EventZoneStageProps) {
  const themeKey = applyStageTheme({ accent, sign });
  const zoneOf = useMemo(() => {
    const por = new Map(zones.map((z) => [z.zone.toLowerCase(), z]));
    // Misma regla que arma las zonas de venta: el boleto puede llamarse «General de pie» y la sección «general».
    const ofertas = zones.map((z) => ({ id: z.offerId, zone: z.zone, name: z.name, basePrice: z.price }));
    const porSeccion = new Map(map.sections.map((s) => [s.slug, offerForSection(s, ofertas)?.id]));
    const porOferta = new Map(zones.map((z) => [z.offerId, z]));
    return (slug: string) =>
      por.get(slug.toLowerCase()) ?? por.get(sectionZoneKey(slug).toLowerCase()) ?? porOferta.get(porSeccion.get(slug) ?? '');
  }, [zones, map]);
  return (
    <div className={className} style={{ height: height ?? '100%' }}>
      <Recinto3D
        key={themeKey}
        map={map}
        ficha={map.venue!.plantilla!}
        zones={zones}
        zoneOf={zoneOf}
        cartel={cartel}
        onPickZone={onPickZone}
        cameraRef={cameraRef}
        onUserInteract={onUserInteract}
        viewFrom={viewFrom}
        viewSeat={viewSeat}
      />
    </div>
  );
}

function EscenaPlano({
  map: mapaOriginal,
  zones: zonasOriginales,
  cartel = null,
  accent,
  sign,
  height,
  className,
  onPickZone,
  cameraRef,
  onUserInteract,
  viewFrom = null,
  viewSeat = null,
}: EventZoneStageProps) {
  const themeKey = applyStageTheme({ accent, sign });

  const { map, zones } = useMemo(() => deFrente(mapaOriginal, zonasOriginales), [mapaOriginal, zonasOriginales]);
  const byZone = useMemo(() => new Map(zones.map((z) => [z.zone, z])), [zones]);

  const { seats, gaZones, seatZone, eyeSeat } = useMemo(() => {
    const seats: Seat3D[] = [];
    const gaZones: GaZone3D[] = [];
    const seatZone = new Map<string, string>();
    // Lugar «típico» de cada zona: la butaca más cerca de su centro (o el centro del piso si es de pie).
    const eyeSeat = new Map<string, string>();
    for (const section of map.sections) {
      const zone =
        byZone.get(section.slug) ??
        zones.find((z) => z.name === section.name || z.zone.toLowerCase() === section.slug.toLowerCase());
      if (!zone) continue;
      if (zone.kind === 'standing') {
        const sold = zone.remaining == null ? 0 : Math.max(0, zone.drawn - zone.remaining);
        // Esquinas invisibles: el 3D encuadra con las butacas y una zona de pie no tiene.
        const pts = zone.outline.length >= 3 ? zone.outline : padOutline(zone.outline);
        pts.forEach(([x, y], i) =>
          seats.push({ id: `ancla-${zone.zone}-${i}`, anchor: true, x, y, elevation: 0, status: 'sold' } as Seat3D),
        );
        const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length;
        const cy = pts.reduce((n, p) => n + p[1], 0) / pts.length;
        const eyeId = `vista-${zone.zone}`;
        seats.push({ id: eyeId, anchor: true, x: cx, y: cy, elevation: 0, status: 'sold' } as Seat3D);
        eyeSeat.set(zone.zone, eyeId);
        gaZones.push({
          id: zone.zone,
          name: zone.name,
          points: zone.outline.length >= 3 ? zone.outline : padOutline(zone.outline),
          capacity: Math.max(zone.drawn, 1),
          // La multitud se ve llena aunque no se haya vendido: es la escena, no el inventario.
          sold: Math.max(sold, Math.round(zone.drawn * 0.75)),
          color: zone.soldOut ? '#3a3f48' : zone.color,
        });
        continue;
      }
      if (section.seats.length && !eyeSeat.has(zone.zone)) {
        const cx = section.seats.reduce((n, st) => n + st.x, 0) / section.seats.length;
        const cy = section.seats.reduce((n, st) => n + st.y, 0) / section.seats.length;
        let best = section.seats[0]!;
        let bestD = Infinity;
        for (const st of section.seats) {
          const d = (st.x - cx) ** 2 + (st.y - cy) ** 2;
          if (d < bestD) {
            bestD = d;
            best = st;
          }
        }
        eyeSeat.set(zone.zone, best.id);
      }
      for (const seat of section.seats) {
        seatZone.set(seat.id, zone.zone);
        seats.push({
          id: seat.id,
          label: seat.label,
          section: zone.name,
          row: seat.row,
          status: zone.soldOut ? 'sold' : 'available',
          // Agotada: gris, para que no invite a tocarla.
          color: zone.soldOut ? '#3a3f48' : zone.color,
          price: zone.price,
          x: seat.x,
          y: seat.y,
          rotation: seat.rotation,
          elevation: seat.elevation,
          position: seat.position,
          coord3d: seat.coord3d,
          levelId: seat.levelId,
        } as Seat3D);
      }
    }
    return { seats, gaZones, seatZone, eyeSeat };
  }, [map, zones, byZone]);

  const pickSeat = useCallback(
    (seatId: string) => {
      const key = seatZone.get(seatId);
      const zone = key ? byZone.get(key) : undefined;
      if (zone && !zone.soldOut) onPickZone?.(zone);
    },
    [seatZone, byZone, onPickZone],
  );

  const pickGa = useCallback(
    (z: GaZone3D) => {
      const zone = byZone.get(z.id);
      if (zone && !zone.soldOut) onPickZone?.(zone);
    },
    [byZone, onPickZone],
  );

  const eye = useMemo(() => {
    const id = viewSeat && seatZone.has(viewSeat) ? viewSeat : viewFrom ? eyeSeat.get(viewFrom) : undefined;
    return id ? [id] : EMPTY;
  }, [viewSeat, viewFrom, seatZone, eyeSeat]);

  const style = {
    ['--stage-accent' as string]: accent || undefined,
    ...(height == null ? { height: '100%' } : {}),
  } as CSSProperties;

  return (
    <div className={className} style={style}>
      <Venue3DViewer
        key={themeKey}
        chrome={false}
        opening="sala"
        zoneTint
        cartel={cartel}
        mode={eye.length ? 'seat' : 'orbit'}
        selectedIds={eye}
        height={height ?? 520}
        fill={height == null}
        seats={seats}
        gaZones={gaZones}
        stage={map.venue?.stage}
        furniture={map.venue?.furniture as never}
        setting={map.venue?.setting}
        onToggleSeat={onPickZone ? pickSeat : undefined}
        onPickGaZone={onPickZone ? pickGa : undefined}
        cameraRef={cameraRef}
        onUserInteract={onUserInteract}
      />
    </div>
  );
}

/**
 * La escena supone al público de frente al escenario (hacia +y del plano). Hay planos dibujados al revés, con el
 * público arriba: ahí la cámara abría de espaldas a la gente. Se les da media vuelta; nada cambia de lugar entre sí.
 */
function deFrente(map: SeatMapData, zones: SaleZone[]): { map: SeatMapData; zones: SaleZone[] } {
  const st = map.venue?.stage;
  if (!st || st.kind === 'field') return { map, zones };
  let suma = 0;
  let n = 0;
  for (const s of map.sections) for (const a of s.seats) (suma += a.y), n++;
  for (const z of zones) if (z.kind === 'standing') for (const p of z.outline) (suma += p[1] * 20), (n += 20);
  const centro = st.y + (st.depth ?? 0) / 2;
  if (!n || suma / n >= centro) return { map, zones };
  const giro = <T extends { x: number; y: number; rotation?: number }>(o: T): T => ({
    ...o,
    x: -o.x,
    y: -o.y,
    ...(o.rotation != null ? { rotation: o.rotation + 180 } : {}),
  });
  return {
    zones: zones.map((z) => ({ ...z, outline: z.outline.map(([x, y]) => [-x, -y] as [number, number]) })),
    map: {
      ...map,
      sections: map.sections.map((s) => ({
        ...s,
        seats: s.seats.map((a) => ({
          ...giro(a),
          position: a.position ? { ...a.position, x: -a.position.x, z: -(a.position.z ?? 0) } : a.position,
          coord3d: a.coord3d ? { ...a.coord3d, x: -a.coord3d.x, z: -a.coord3d.z } : a.coord3d,
        })),
      })) as SeatMapData['sections'],
      venue: {
        ...map.venue!,
        stage: { ...st, x: -(st.x + st.width), y: -(st.y + (st.depth ?? 0)) },
        furniture: map.venue?.furniture?.map(giro),
      },
    },
  };
}

/** Una zona de pie con menos de 3 puntos distintos se vuelve un cuadrito para tener piso. */
const EMPTY: string[] = [];

function padOutline(points: Array<[number, number]>): Array<[number, number]> {
  const [x, y] = points[0] ?? [0, 0];
  return [
    [x - 40, y - 30],
    [x + 40, y - 30],
    [x + 40, y + 30],
    [x - 40, y + 30],
  ];
}
