import type { SeatMapData, SeatMapSection } from './types';

/**
 * Mapa de zonas de un evento (segundo modo de venta, opcional).
 *
 * Todo evento vende por acceso general. Si además tiene un mapa publicado
 * (`EventSeatMap.snapshotData`) y su `metadata.saleMode` no es «general», la
 * página del evento muestra el mapa y cada zona lleva a su propia compra.
 *
 * La liga entre el dibujo y el inventario es una sola regla: el `slug` de la
 * sección es el `zone` del boleto (`Offer.zone`). Este archivo no sabe nada de
 * three.js ni del DOM: lo usan la API (validar al guardar), el admin
 * (vista previa) y la tienda (pintar y ligar cada zona).
 */

export type EventSaleMode = 'general' | 'map';
export type SaleZoneKind = 'seated' | 'standing' | 'tables';

/** Llave en `Event.metadata` donde vive el modo de venta. */
export const SALE_MODE_META_KEY = 'saleMode';

/** Lo mínimo de un boleto (`Offer`) que hace falta para ligarlo a una zona. */
export interface SaleZoneOffer {
  id: string;
  zone: string;
  name?: string | null;
  basePrice: string | number;
  remainingQuantity?: number | null;
  totalQuantity?: number | null;
  isAvailable?: boolean | null;
}

export interface SaleZone {
  /** `Offer.zone` = `section.slug`. */
  zone: string;
  offerId: string;
  name: string;
  color: string;
  kind: SaleZoneKind;
  price: number;
  /** null cuando la API no manda el cupo. */
  remaining: number | null;
  soldOut: boolean;
  /** Puntos dibujados (no es el aforo: una zona de pie dibuja una muestra). */
  drawn: number;
  /** Centro y contorno (envolvente convexa) en coordenadas del mapa. */
  center: { x: number; y: number };
  outline: Array<[number, number]>;
  /** Un contorno por tramo (una zona en anillo tiene varios). */
  outlines: Array<Array<[number, number]>>;
  href: string;
}

/** Lo que la tienda necesita para listar las zonas sin bajar el mapa: `saleZones` de `GET /discovery/events/:slug`. */
export type ZonaDelMapa = Pick<SaleZone, 'zone' | 'offerId' | 'name' | 'color' | 'kind'>;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Lee un `snapshotData` crudo (JSON de la API) y lo devuelve solo si es un mapa usable. */
export function readSeatMap(raw: unknown): SeatMapData | null {
  if (!isRecord(raw) || !Array.isArray(raw.sections)) return null;
  const sections = (raw.sections as unknown[]).filter(
    (s): s is SeatMapSection =>
      isRecord(s) &&
      typeof s.slug === 'string' &&
      s.slug.length > 0 &&
      Array.isArray(s.seats) &&
      (s.seats.length > 0 || shapePoints(s as unknown as SeatMapSection).length >= 3),
  );
  if (!sections.length) return null;
  return { ...(raw as unknown as SeatMapData), sections };
}

/**
 * Modo de venta del evento. «map» solo si hay mapa usable y nadie lo apagó.
 * Sin mapa siempre es «general» (la Feria, por ejemplo).
 */
export function eventSaleMode(input: {
  metadata?: unknown;
  seatMap?: { snapshotData?: unknown } | null;
}): EventSaleMode {
  const meta = isRecord(input.metadata) ? input.metadata : {};
  if (meta[SALE_MODE_META_KEY] === 'general') return 'general';
  return readSeatMap(input.seatMap?.snapshotData) ? 'map' : 'general';
}

export function normalizeZoneKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Contorno dibujado de una zona de pie (`shape.points`), si lo trae. */
export function shapePoints(section: Pick<SeatMapSection, 'shape'>): Array<[number, number]> {
  const pts = (section.shape as { points?: unknown } | undefined)?.points;
  if (!Array.isArray(pts)) return [];
  return pts
    .filter((p): p is [number, number] => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => [Number(p[0]), Number(p[1])]);
}

/**
 * Llave de boleto de una sección. Una zona partida en tramos (anillo de palenque) repite el
 * `zone` con sufijo `~2`, `~3`…: todos los tramos llevan al mismo boleto.
 */
export function sectionZoneKey(slug: string): string {
  return slug.replace(/~\d+$/, '');
}

/** Boleto de una sección: primero por `zone === slug`, luego por nombre normalizado. */
export function offerForSection<T extends SaleZoneOffer>(
  section: Pick<SeatMapSection, 'slug' | 'name'>,
  offers: readonly T[],
): T | undefined {
  const key = sectionZoneKey(section.slug);
  const exact = offers.find((o) => o.zone === key);
  if (exact) return exact;
  const slug = normalizeZoneKey(key);
  const name = normalizeZoneKey(section.name);
  return offers.find((o) => {
    const z = normalizeZoneKey(o.zone);
    const n = o.name ? normalizeZoneKey(o.name) : '';
    return z === slug || z === name || (n !== '' && (n === name || n === slug));
  });
}

export function sectionKind(section: Pick<SeatMapSection, 'seats'>): SaleZoneKind {
  // Zona de pie del motor de planos: sin butacas, con contorno y aforo.
  const seats = section.seats ?? [];
  if (!seats.length) return 'standing';
  const meta = (i: number) => (seats[i]?.metadata ?? {}) as Record<string, unknown>;
  if (meta(0).standing === true || seats[0]?.row === 'GA') return 'standing';
  if (typeof meta(0).table === 'string') return 'tables';
  return 'seated';
}

/** Envolvente convexa (monotone chain). Devuelve los puntos en orden antihorario. */
export function convexHull(points: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
  const pts = Array.from(new Map(points.map((p) => [`${p[0]},${p[1]}`, [p[0], p[1]] as [number, number]])).values());
  if (pts.length < 3) return pts;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Array<[number, number]> = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Array<[number, number]> = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/** Liga de compra de una zona en el subdominio del evento. */
export function zoneHref(zone: string, basePath = '/boletos'): string {
  return `${basePath}?zona=${encodeURIComponent(zone)}`;
}

function toNumber(v: string | number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Lo que cambia con la venta: precio, cupo y liga. */
function ventaDe(offer: SaleZoneOffer, basePath?: string): Pick<SaleZone, 'price' | 'remaining' | 'soldOut' | 'href'> {
  const remaining =
    typeof offer.remainingQuantity === 'number' ? Math.max(0, offer.remainingQuantity) : null;
  return {
    price: toNumber(offer.basePrice),
    remaining,
    soldOut: offer.isAvailable === false || remaining === 0,
    href: zoneHref(offer.zone, basePath),
  };
}

/**
 * Las mismas zonas de {@link saleZonesFromMap} cuando el mapa todavía no se baja: nombre, color, precio y cupo ya son
 * los buenos; el dibujo (`outline`, `center`) llega con el mapa.
 */
export function saleZonesSinMapa(
  zonas: readonly ZonaDelMapa[],
  offers: readonly SaleZoneOffer[],
  opts: { basePath?: string } = {},
): SaleZone[] {
  return zonas.flatMap((z) => {
    const offer = offers.find((o) => o.id === z.offerId);
    return offer ? [{ ...z, ...ventaDe(offer, opts.basePath), drawn: 0, center: { x: 0, y: 0 }, outline: [], outlines: [] }] : [];
  });
}

/**
 * Zonas vendibles: cada sección del mapa con su boleto. Las secciones sin
 * boleto no se venden (se omiten); usa {@link validateEventSeatMap} para
 * detectarlo antes de publicar.
 */
export function saleZonesFromMap(
  map: SeatMapData,
  offers: readonly SaleZoneOffer[],
  opts: { basePath?: string } = {},
): SaleZone[] {
  const zones = new Map<string, SaleZone & { _pts: Array<[number, number]> }>();
  for (const section of map.sections) {
    const offer = offerForSection(section, offers);
    if (!offer) continue;
    const seatPts = section.seats.map((s) => [s.x, s.y] as [number, number]);
    const shape = shapePoints(section);
    const pts = seatPts.length ? seatPts : shape;
    if (!pts.length) continue;
    const outline = shape.length >= 3 && !seatPts.length ? shape : convexHull(pts);
    const capacity = (section as { capacity?: number }).capacity;
    const drawn = seatPts.length || (typeof capacity === 'number' ? capacity : 0);
    const prev = zones.get(offer.id);
    if (prev) {
      prev._pts.push(...pts);
      prev.outlines.push(outline);
      prev.drawn += drawn;
      continue;
    }
    zones.set(offer.id, {
      zone: offer.zone,
      offerId: offer.id,
      name: offer.name?.trim() || section.name,
      color: section.color,
      kind: map.venue?.plantilla?.id === 'salon' && seatPts.length ? 'tables' : sectionKind(section),
      ...ventaDe(offer, opts.basePath),
      drawn,
      center: { x: 0, y: 0 },
      outline,
      outlines: [outline],
      _pts: [...pts],
    });
  }
  return Array.from(zones.values()).map(({ _pts, ...zone }) => {
    const cx = _pts.reduce((n, p) => n + p[0], 0) / Math.max(1, _pts.length);
    const cy = _pts.reduce((n, p) => n + p[1], 0) / Math.max(1, _pts.length);
    return { ...zone, center: { x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10 } };
  });
}

export interface EventSeatMapCheck {
  ok: boolean;
  /** Errores que impiden publicar (zona sin boleto, boleto repetido). */
  problems: string[];
  /** Avisos que no bloquean (boleto sin zona en el mapa: se sigue vendiendo como general). */
  warnings: string[];
}

/** Revisa que cada zona del mapa lleve a un boleto distinto del evento. */
export function validateEventSeatMap(
  map: SeatMapData | null,
  offers: readonly SaleZoneOffer[],
): EventSeatMapCheck {
  const problems: string[] = [];
  const warnings: string[] = [];
  if (!map || !map.sections.length) {
    return { ok: false, problems: ['El mapa no tiene zonas.'], warnings };
  }
  const used = new Map<string, string>();
  for (const section of map.sections) {
    if (!section.seats?.length && shapePoints(section).length < 3) {
      problems.push(`La zona «${section.name}» no tiene lugares dibujados.`);
    }
    const offer = offerForSection(section, offers);
    if (!offer) {
      problems.push(`La zona «${section.name}» no corresponde a ningún boleto del evento.`);
      continue;
    }
    const prev = used.get(offer.id);
    const isPart = section.slug !== sectionZoneKey(section.slug);
    if (prev && !isPart) problems.push(`Las zonas «${prev}» y «${section.name}» llevan al mismo boleto.`);
    else if (!prev) used.set(offer.id, section.name);
  }
  for (const offer of offers) {
    if (!used.has(offer.id)) {
      warnings.push(`El boleto «${offer.name || offer.zone}» no aparece en el mapa.`);
    }
  }
  return { ok: problems.length === 0, problems, warnings };
}
