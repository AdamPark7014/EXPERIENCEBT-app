'use client';

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  calculateSightlines,
  normalizeSeatMap,
  projectTo2D,
  resolveGeometry,
  sightlineHeatColor,
  priceHeatColor,
  buildEgressPathOverlays,
} from '@boletera/venue-engine';
import styles from './PosSeatMap.module.scss';

/**
 * Si el último toque fue para mover o acercar el mapa, no elige asiento al soltar. Es de módulo
 * porque en la taquilla hay un solo mapa a la vez.
 */
const gesture = { moved: false };

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
/** Above this seat count, seats render on canvas (SVG stays for venue chrome). */
const CANVAS_SEAT_THRESHOLD = 64;
const SEAT_HALF_W = 7;
const SEAT_HALF_H = 6;
const SEAT_HELD_FALLBACK = '#d4a017';
const SEAT_ACCENT_STROKE_FALLBACK = 'rgba(255, 106, 19, 0.85)';

function cssToken(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/**
 * Tema claro u oscuro de la taquilla: al cambiar, el lienzo de asientos se vuelve a pintar con los
 * colores del tema (el SVG ya los toma de CSS).
 */
function useThemeTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const obs = new MutationObserver(bump);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', bump);
    return () => {
      obs.disconnect();
      mq.removeEventListener('change', bump);
    };
  }, []);
  return tick;
}

function seatHeldColor(): string {
  return cssToken('--seat-held', SEAT_HELD_FALLBACK);
}

function seatAccentStroke(alpha = 0.85): string {
  const rgb = cssToken('--accent-rgb', '255, 106, 19');
  if (rgb.includes(',')) return `rgba(${rgb}, ${alpha})`;
  return SEAT_ACCENT_STROKE_FALLBACK;
}

type HeatMode = 'off' | 'price' | 'view';

type MapData = {
  version?: number;
  sections?: {
    id?: string;
    name?: string;
    slug?: string;
    zone?: string;
    color?: string;
    seats?: { id: string; label?: string; x: number; y: number; rotation?: number }[];
  }[];
  viewport?: { minX?: number; minY?: number; width?: number; height?: number };
};

type OfferRow = { id: string; zone: string; name?: string; basePrice: string | number };

type SeatView = {
  id: string;
  sectionId: string;
  levelId?: string;
  x: number;
  y: number;
  rotation?: number;
  label: string;
  /** Fila tal como viene del mapa; si falta, se saca de la etiqueta («A-12»). */
  row?: string;
  color?: string;
  sectionName: string;
  sectionColor: string;
  price?: number;
  visibility?: {
    blocked?: boolean;
    restrictedView?: boolean;
    premiumView?: boolean;
  };
};

type PosSeatMapProps = {
  eventId: string;
  mapData: MapData | null;
  selected: string[];
  onToggle: (seatId: string) => void;
  offers?: OfferRow[];
  /** Zona elegida en la venta: al cambiarla el mapa se acerca a ella y «+» acerca ahí. */
  focusZone?: string;
};

function statusesEqual(a: Record<string, string>, b: Record<string, string>) {
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  for (const k of ak) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function seatFillColor(
  seat: SeatView,
  status: string | undefined,
  isSelected: boolean,
  heatMode: HeatMode,
  priceRange: { min: number; max: number },
  priceCap: number | null,
  viewScore: number | undefined,
): string {
  const blocked = Boolean(seat.visibility?.blocked);
  const price = typeof seat.price === 'number' ? seat.price : 0;
  const overBudget = priceCap != null && price > priceCap;
  if (isSelected) return cssToken('--seat-selected', '#e11d48');
  if (blocked || !status || status === 'sold' || status === 'none') return cssToken('--seat-sold', '#3f3f46');
  if (status === 'held') return seatHeldColor();
  if (overBudget) return cssToken('--seat-over', '#2a2a2e');
  if (heatMode === 'price' && price > 0 && priceRange.max > 0) {
    return priceHeatColor(price, priceRange.min, priceRange.max);
  }
  if (heatMode === 'view' && viewScore != null) return sightlineHeatColor(viewScore);
  return seat.sectionColor;
}

function isSeatDisabled(
  seat: SeatView,
  status: string | undefined,
  priceCap: number | null,
): boolean {
  const blocked = Boolean(seat.visibility?.blocked);
  const price = typeof seat.price === 'number' ? seat.price : 0;
  const overBudget = priceCap != null && price > priceCap;
  // Sin estado (disponibilidad por llegar) o 'none' (mapa sin publicar) tampoco se vende.
  return status !== 'available' || blocked || overBudget;
}

/** «A-12» → fila «A» y número «12». Con la fila del mapa se usa esa; sin guion, todo es número. */
function splitSeatLabel(label: string, row?: string): { row: string; num: string } {
  if (row) {
    const rest = label.startsWith(row) ? label.slice(row.length).replace(/^[\s\-·.]+/, '') : '';
    return { row, num: rest || label.slice(label.lastIndexOf('-') + 1) || label };
  }
  const i = label.lastIndexOf('-');
  if (i <= 0) return { row: '', num: label };
  return { row: label.slice(0, i), num: label.slice(i + 1) };
}

/** Con el asiento a 20 px o más en pantalla ya cabe su número. */
const NUMBERS_MIN_SCALE = 20 / (SEAT_HALF_W * 2);
/** Con el dedo: por debajo de este tamaño no se atina a un asiento, así que el primer toque acerca. */
const TOUCH_MIN_SCALE = 18 / (SEAT_HALF_W * 2);
const TOUCH_PICK_SCALE = 32 / (SEAT_HALF_W * 2);

/** Simple uniform grid for O(1)-ish hit tests on dense maps. */
function buildSeatGrid(seats: SeatView[], cell = 28) {
  const grid = new Map<string, string[]>();
  for (const s of seats) {
    const cx = Math.floor(s.x / cell);
    const cy = Math.floor(s.y / cell);
    const key = `${cx}:${cy}`;
    const bucket = grid.get(key);
    if (bucket) bucket.push(s.id);
    else grid.set(key, [s.id]);
  }
  return { grid, cell };
}

function hitTestSeat(
  worldX: number,
  worldY: number,
  seatsById: Map<string, SeatView>,
  index: ReturnType<typeof buildSeatGrid>,
): string | null {
  const { grid, cell } = index;
  const cx = Math.floor(worldX / cell);
  const cy = Math.floor(worldY / cell);
  let best: string | null = null;
  let bestD = Infinity;
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      const bucket = grid.get(`${cx + dx}:${cy + dy}`);
      if (!bucket) continue;
      for (const id of bucket) {
        const s = seatsById.get(id);
        if (!s) continue;
        const ddx = worldX - s.x;
        const ddy = worldY - s.y;
        if (Math.abs(ddx) <= SEAT_HALF_W + 2 && Math.abs(ddy) <= SEAT_HALF_H + 2) {
          const d = ddx * ddx + ddy * ddy;
          if (d < bestD) {
            bestD = d;
            best = id;
          }
        }
      }
    }
  }
  return best;
}

type SeatLayerProps = {
  seats: SeatView[];
  statusBySeat: Record<string, string>;
  selectedSet: Set<string>;
  heatMode: HeatMode;
  priceRange: { min: number; max: number };
  priceCap: number | null;
  sightlineBySeat: Map<string, number> | null;
  focusedId: string | null;
  onFocus: (id: string) => void;
  onToggle: (id: string) => void;
  useCanvas: boolean;
  scale: number;
  tx: number;
  ty: number;
  levelFilter: string | 'ALL';
};

const SvgSeatLayer = memo(function SvgSeatLayer({
  seats,
  statusBySeat,
  selectedSet,
  heatMode,
  priceRange,
  priceCap,
  sightlineBySeat,
  onFocus,
  onToggle,
  levelFilter,
  showNumbers,
}: Omit<SeatLayerProps, 'useCanvas' | 'scale' | 'tx' | 'ty' | 'focusedId'> & { showNumbers: boolean }) {
  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent, seatId: string, disabled: boolean) => {
      if (disabled) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onToggle(seatId);
      }
    },
    [onToggle],
  );

  const layerSeats = useMemo(
    () =>
      levelFilter === 'ALL'
        ? seats
        : seats.filter((s) => (s.levelId ?? '') === levelFilter),
    [seats, levelFilter],
  );

  return (
    <>
      {layerSeats.map((s) => {
        const st = statusBySeat[s.id];
        const disabled = isSeatDisabled(s, st, priceCap);
        const isSelected = selectedSet.has(s.id);
        const restricted = Boolean(s.visibility?.restrictedView);
        const fill = seatFillColor(
          s,
          st,
          isSelected,
          heatMode,
          priceRange,
          priceCap,
          sightlineBySeat?.get(s.id),
        );
        const blocked = Boolean(s.visibility?.blocked);
        const price = typeof s.price === 'number' ? s.price : 0;
        const overBudget = priceCap != null && price > priceCap;
        return (
          <g
            key={s.id}
            transform={`translate(${s.x} ${s.y}) rotate(${s.rotation ?? 0})`}
            opacity={blocked || overBudget ? 0.4 : 1}
          >
            <rect
              x={-SEAT_HALF_W}
              y={-SEAT_HALF_H}
              width={SEAT_HALF_W * 2}
              height={SEAT_HALF_H * 2}
              rx={2}
              fill={fill}
              stroke={isSelected ? cssToken('--seat-ring', '#fff') : restricted ? cssToken('--seat-restricted', 'rgba(148,163,184,0.9)') : 'transparent'}
              strokeWidth={1.5}
              strokeDasharray={restricted ? '2 1.5' : undefined}
              className={disabled ? styles.seatDisabled : styles.seat}
              tabIndex={disabled ? -1 : 0}
              role="button"
              aria-label={s.label}
              aria-pressed={isSelected}
              aria-disabled={disabled}
              onFocus={() => onFocus(s.id)}
              onClick={() => !disabled && !gesture.moved && onToggle(s.id)}
              onKeyDown={(e) => onKeyDown(e, s.id, disabled)}
            />
            {showNumbers ? (
              <text y={0.3} textAnchor="middle" dominantBaseline="middle" className={styles.seatNum}>
                {splitSeatLabel(s.label, s.row).num}
              </text>
            ) : null}
          </g>
        );
      })}
    </>
  );
});

const CanvasSeatLayer = memo(function CanvasSeatLayer({
  seats,
  statusBySeat,
  selectedSet,
  heatMode,
  priceRange,
  priceCap,
  sightlineBySeat,
  focusedId,
  onFocus,
  onToggle,
  onZoomTo,
  scale,
  tx,
  ty,
  levelFilter,
}: Omit<SeatLayerProps, 'useCanvas'> & { onZoomTo: (factor: number, x: number, y: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const seatsById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const visible = useMemo(
    () => (levelFilter === 'ALL' ? seats : seats.filter((s) => (s.levelId ?? '') === levelFilter)),
    [seats, levelFilter],
  );
  const index = useMemo(() => buildSeatGrid(visible), [visible]);
  /** Filas con su asiento más a la izquierda, para fijar su nombre al borde al acercar. */
  const rowHeads = useMemo(() => {
    const first = new Map<string, SeatView>();
    for (const st of visible) {
      const { row } = splitSeatLabel(st.label, st.row);
      if (!row) continue;
      const key = st.sectionId + '|' + row;
      const cur = first.get(key);
      if (!cur || st.x < cur.x) first.set(key, st);
    }
    return [...first.values()].map((st) => ({ row: splitSeatLabel(st.label, st.row).row, x: st.x, y: st.y }));
  }, [visible]);
  const drawGen = useRef(0);
  const themeTick = useThemeTick();

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w <= 0 || h <= 0) return;
    const gen = ++drawGen.current;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx || gen !== drawGen.current) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);

    for (const s of visible) {
      const st = statusBySeat[s.id];
      const disabled = isSeatDisabled(s, st, priceCap);
      const isSelected = selectedSet.has(s.id);
      const restricted = Boolean(s.visibility?.restrictedView);
      const blocked = Boolean(s.visibility?.blocked);
      const price = typeof s.price === 'number' ? s.price : 0;
      const overBudget = priceCap != null && price > priceCap;
      const fill = seatFillColor(
        s,
        st,
        isSelected,
        heatMode,
        priceRange,
        priceCap,
        sightlineBySeat?.get(s.id),
      );

      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.rotation) ctx.rotate((s.rotation * Math.PI) / 180);
      ctx.globalAlpha = blocked || overBudget ? 0.4 : disabled && !isSelected ? 0.55 : 1;
      ctx.beginPath();
      const r = 2;
      const x = -SEAT_HALF_W;
      const y = -SEAT_HALF_H;
      const bw = SEAT_HALF_W * 2;
      const bh = SEAT_HALF_H * 2;
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + bw, y, x + bw, y + bh, r);
      ctx.arcTo(x + bw, y + bh, x, y + bh, r);
      ctx.arcTo(x, y + bh, x, y, r);
      ctx.arcTo(x, y, x + bw, y, r);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (isSelected || restricted || focusedId === s.id) {
        ctx.strokeStyle =
          isSelected || focusedId === s.id
            ? cssToken('--seat-ring', '#fff')
            : cssToken('--seat-restricted', 'rgba(148,163,184,0.9)');
        ctx.lineWidth = 1.5 / Math.max(scale, 0.5);
        if (restricted && !isSelected) ctx.setLineDash([2, 1.5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
    if (scale >= NUMBERS_MIN_SCALE) {
      // Número de cada asiento visible en pantalla (solo los que caben en el marco).
      const x0 = -tx / scale - SEAT_HALF_W;
      const y0 = -ty / scale - SEAT_HALF_H;
      const x1 = (w - tx) / scale + SEAT_HALF_W;
      const y1 = (h - ty) / scale + SEAT_HALF_H;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${7 / Math.max(1, scale / NUMBERS_MIN_SCALE) + 0.5}px system-ui, sans-serif`;
      for (const s of visible) {
        if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue;
        const st = statusBySeat[s.id];
        const sel = selectedSet.has(s.id);
        ctx.fillStyle = sel ? '#fff' : isSeatDisabled(s, st, priceCap) ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.78)';
        ctx.fillText(splitSeatLabel(s.label, s.row).num, s.x, s.y + 0.3);
      }
    }
    ctx.restore();
    if (scale >= NUMBERS_MIN_SCALE) {
      // Nombre de la fila a la izquierda de su primer asiento; si la fila sigue fuera del marco,
      // se queda pegado al borde izquierdo para saber siempre en qué fila estás.
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Sin encimarse: si una etiqueta cae sobre otra ya puesta, se omite.
      const placed: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
      for (const r of rowHeads) {
        const sy = ty + r.y * scale;
        if (sy < 8 || sy > h - 8) continue;
        const tw = Math.max(20, ctx.measureText(r.row).width + 10);
        const sx = Math.max(tw / 2 + 4, tx + (r.x - SEAT_HALF_W) * scale - tw / 2 - 4);
        if (sx > w - 16) continue;
        const box = { x0: sx - tw / 2 - 2, x1: sx + tw / 2 + 2, y0: sy - 11, y1: sy + 11 };
        if (placed.some((b) => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)) continue;
        placed.push(box);
        ctx.fillStyle = 'rgba(10,10,12,0.82)';
        ctx.beginPath();
        ctx.roundRect?.(sx - tw / 2, sy - 9, tw, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillText(r.row, sx, sy + 0.5);
      }
    }
  }, [
    visible,
    rowHeads,
    statusBySeat,
    selectedSet,
    heatMode,
    priceRange,
    priceCap,
    sightlineBySeat,
    focusedId,
    scale,
    tx,
    ty,
    themeTick,
  ]);

  useEffect(() => {
    let raf = 0;
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [paint]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      requestAnimationFrame(paint);
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [paint]);

  const toWorld = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      if (scale === 0) return null;
      return { x: (sx - tx) / scale, y: (sy - ty) / scale };
    },
    [scale, tx, ty],
  );

  const lastToggleRef = useRef<{ id: string; at: number } | null>(null);

  const onPointer = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (gesture.moved) return;
      if (e.pointerType === 'touch' && scale > 0 && scale < TOUCH_MIN_SCALE) {
        const box = e.currentTarget.getBoundingClientRect();
        onZoomTo(TOUCH_PICK_SCALE / scale, e.clientX - box.left, e.clientY - box.top);
        return;
      }
      const world = toWorld(e.clientX, e.clientY);
      if (!world) return;
      const id = hitTestSeat(world.x, world.y, seatsById, index);
      if (!id) return;
      const seat = seatsById.get(id);
      if (!seat) return;
      onFocus(id);
      if (isSeatDisabled(seat, statusBySeat[id], priceCap)) return;
      const now = performance.now();
      const last = lastToggleRef.current;
      if (last && last.id === id && now - last.at < 280) return;
      lastToggleRef.current = { id, at: now };
      e.preventDefault();
      onToggle(id);
    },
    [toWorld, scale, onZoomTo, seatsById, index, onFocus, onToggle, statusBySeat, priceCap],
  );

  const focused = focusedId ? seatsById.get(focusedId) : undefined;
  const focusedDisabled = focused ? isSeatDisabled(focused, statusBySeat[focused.id], priceCap) : true;

  const onKeyNav = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (!visible.length) return;
      const idx = focusedId ? visible.findIndex((s) => s.id === focusedId) : -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = visible[(idx + 1 + visible.length) % visible.length];
        onFocus(next.id);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = visible[(idx - 1 + visible.length) % visible.length];
        onFocus(next.id);
      } else if ((e.key === 'Enter' || e.key === ' ') && focusedId && !focusedDisabled) {
        e.preventDefault();
        onToggle(focusedId);
      }
    },
    [visible, focusedId, focusedDisabled, onFocus, onToggle],
  );

  return (
    <div ref={wrapRef} className={styles.canvasLayer}>
      <canvas
        ref={canvasRef}
        className={styles.seatCanvas}
        onPointerUp={onPointer}
        aria-hidden
      />
      <button
        type="button"
        className={styles.canvasA11y}
        aria-label={
          focused
            ? `${focused.label}${focused.sectionName ? ` · ${focused.sectionName}` : ''}${
                focused.price != null ? ` · $${focused.price}` : ''
              }. Flechas para navegar, Enter para seleccionar.`
            : 'Mapa de asientos. Usa flechas para enfocar un asiento.'
        }
        aria-pressed={focusedId ? selectedSet.has(focusedId) : undefined}
        aria-disabled={focusedDisabled}
        onKeyDown={onKeyNav}
        onClick={() => {
          if (focusedId && !focusedDisabled) onToggle(focusedId);
        }}
      />
    </div>
  );
});

export const PosSeatMap = memo(function PosSeatMap({
  eventId,
  mapData,
  selected,
  onToggle,
  offers = [],
  focusZone,
}: PosSeatMapProps) {
  const [statusBySeat, setStatusBySeat] = useState<Record<string, string>>({});
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<string | 'ALL'>('ALL');
  const [heatMode, setHeatMode] = useState<HeatMode>('off');
  const [showEgress, setShowEgress] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [priceCap, setPriceCap] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  /** Escala con la que cabe todo el mapa; el acercamiento llega hasta 24 veces eso. */
  const fitRef = useRef(1);
  const viewRef = useRef({ scale: 1, tx: 0, ty: 0 });
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; mid: { x: number; y: number } } | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const statusRef = useRef(statusBySeat);
  statusRef.current = statusBySeat;

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const map = useMemo(() => normalizeSeatMap(mapData ?? { sections: [] }), [mapData]);
  const scene = useMemo(() => resolveGeometry(map), [map]);
  const projected = useMemo(() => projectTo2D(scene), [scene]);
  // El escenario cuenta en la medida: si no, queda pegado al borde de arriba o cortado.
  const bounds = useMemo(() => {
    const b = projected.bounds;
    const top = Math.min(b.minY, projected.stage ? projected.stage.y : b.minY - 32);
    return { ...b, minY: top, height: b.height + (b.minY - top) };
  }, [projected.bounds, projected.stage]);

  const offersKey = useMemo(
    () => offers.map((o) => `${o.id}:${o.zone}:${o.basePrice}`).join('|'),
    [offers],
  );

  const seats: SeatView[] = useMemo(() => {
    return projected.seats.map((s) => {
      const section = map.sections.find((sec) => sec.id === s.sectionId);
      const offer =
        offers.find(
          (o) =>
            o.zone.toLowerCase() === (section?.slug ?? '').toLowerCase() ||
            o.zone.toLowerCase() === (section?.name ?? '').toLowerCase(),
        ) ?? null;
      return {
        id: s.id,
        sectionId: s.sectionId,
        levelId: s.levelId,
        x: s.x,
        y: s.y,
        rotation: s.rotation,
        label: s.label,
        row: s.row && s.row !== 'GA' ? s.row : undefined,
        color: s.color,
        sectionName: section?.name ?? s.sectionId,
        sectionColor: s.color || section?.color || '#5b9fd4',
        price: offer ? Number(offer.basePrice) : undefined,
        visibility: s.visibility,
      };
    });
    // offersKey captures offers content without unstable array identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projected.seats, map.sections, offersKey]);

  const seatsRef = useRef<SeatView[]>([]);
  seatsRef.current = seats;

  const levels = useMemo(() => {
    const list = [...(map.venue?.levels ?? [])];
    list.sort((a, b) => a.zIndex - b.zIndex);
    return list;
  }, [map.venue?.levels]);

  const visibleSeats = useMemo(() => {
    if (levelFilter === 'ALL') return seats;
    return seats.filter((s) => (s.levelId ?? '') === levelFilter);
  }, [seats, levelFilter]);

  const useCanvas = seats.length >= CANVAS_SEAT_THRESHOLD;

  /** Nombre de cada fila junto a su primer asiento; se muestra al acercar. */
  const rowMarks = useMemo(() => {
    const first = new Map<string, SeatView>();
    for (const st of visibleSeats) {
      const { row } = splitSeatLabel(st.label, st.row);
      if (!row) continue;
      const key = st.sectionId + '|' + row;
      const cur = first.get(key);
      if (!cur || st.x < cur.x) first.set(key, st);
    }
    return [...first.entries()].map(([key, st]) => ({
      key,
      row: splitSeatLabel(st.label, st.row).row,
      x: st.x - SEAT_HALF_W - 3,
      y: st.y,
    }));
  }, [visibleSeats]);

  const priceRange = useMemo(() => {
    const prices = visibleSeats
      .map((s) => s.price)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
    if (!prices.length) return { min: 0, max: 0 };
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }, [visibleSeats]);

  // El tope de precio solo filtra con «Precio» encendido; antes quedaba fijo al primer máximo y
  // los asientos VIP salían grises y sin poder elegirse (capataz r62).
  useEffect(() => {
    if (priceRange.max > 0) setPriceCap(priceRange.max);
  }, [priceRange.max]);
  const activeCap = heatMode === 'price' ? priceCap : null;

  const sightlineBySeat = useMemo(() => {
    if (heatMode !== 'view') return null;
    const result = calculateSightlines(scene, {
      levelId: levelFilter === 'ALL' ? undefined : levelFilter,
    });
    return new Map(result.scores.map((s) => [s.seatId, s.score]));
  }, [heatMode, scene, levelFilter]);

  function toggleHeat(mode: Exclude<HeatMode, 'off'>) {
    setHeatMode((cur) => (cur === mode ? 'off' : mode));
  }

  const egressOverlay = useMemo(() => {
    if (!showEgress) return null;
    return buildEgressPathOverlays(scene, {
      levelId: levelFilter === 'ALL' ? undefined : levelFilter,
    });
  }, [showEgress, scene, levelFilter]);

  const highlightEgressSectionId = useMemo(() => {
    if (!egressOverlay?.paths.length) return null;
    if (selected.length) {
      const seat = seats.find((s) => s.id === selected[0]);
      if (seat?.sectionId) return seat.sectionId;
    }
    return egressOverlay.paths[0]?.sectionId ?? null;
  }, [egressOverlay, selected, seats]);

  useEffect(() => {
    viewRef.current = { scale, tx, ty };
  }, [scale, tx, ty]);

  /** Acerca o aleja manteniendo fijo el punto (cx, cy) del marco. */
  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    const v = viewRef.current;
    const min = fitRef.current * 0.8;
    const max = Math.max(fitRef.current * 24, 3);
    const next = Math.min(max, Math.max(min, v.scale * factor));
    const k = next / v.scale;
    const view = { scale: next, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
    viewRef.current = view;
    setScale(view.scale);
    setTx(view.tx);
    setTy(view.ty);
  }, []);

  const zoomCenter = useCallback(
    (factor: number) => {
      const el = viewportRef.current;
      if (el) zoomAt(factor, el.clientWidth / 2, el.clientHeight / 2);
    },
    [zoomAt],
  );

  /** Asientos de la zona elegida en la venta (por slug o nombre, igual que las ofertas). */
  const zoneSeats = useMemo(() => {
    const z = (focusZone ?? '').trim().toLowerCase();
    if (!z) return [] as SeatView[];
    const ids = new Set(
      map.sections
        .filter((sec) => (sec.slug ?? '').toLowerCase() === z || (sec.name ?? '').toLowerCase() === z)
        .map((sec) => sec.id),
    );
    return ids.size ? seats.filter((st) => ids.has(st.sectionId)) : [];
  }, [focusZone, map.sections, seats]);

  /** Lleva la vista a encuadrar esos asientos, sin pasar del acercamiento máximo. */
  const frameSeats = useCallback((list: SeatView[]) => {
    const el = viewportRef.current;
    if (!el || !list.length) return;
    const xs = list.map((p) => p.x);
    const ys = list.map((p) => p.y);
    const minX = Math.min(...xs) - SEAT_HALF_W * 3;
    const maxX = Math.max(...xs) + SEAT_HALF_W * 3;
    const minY = Math.min(...ys) - SEAT_HALF_H * 3;
    const maxY = Math.max(...ys) + SEAT_HALF_H * 3;
    const fit = Math.min(el.clientWidth / (maxX - minX), el.clientHeight / (maxY - minY));
    const next = Math.min(Math.max(fitRef.current * 24, 3), Math.max(fitRef.current, fit));
    const view = {
      scale: next,
      tx: el.clientWidth / 2 - ((minX + maxX) / 2) * next,
      ty: el.clientHeight / 2 - ((minY + maxY) / 2) * next,
    };
    viewRef.current = view;
    setScale(view.scale);
    setTx(view.tx);
    setTy(view.ty);
  }, []);

  /**
   * «+» acerca hacia lo que importa: los asientos elegidos, si no la zona elegida. Antes acercaba
   * al centro del mapa, que suele estar vacío (capataz r62).
   */
  const zoomIn = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const picked = selected.length ? seats.filter((p) => selectedSet.has(p.id)) : zoneSeats;
    if (!picked.length) {
      zoomCenter(1.6);
      return;
    }
    const v = viewRef.current;
    const cx = picked.reduce((a, p) => a + p.x, 0) / picked.length;
    const cy = picked.reduce((a, p) => a + p.y, 0) / picked.length;
    const next = Math.min(Math.max(fitRef.current * 24, 3), v.scale * 1.6);
    const view = { scale: next, tx: el.clientWidth / 2 - cx * next, ty: el.clientHeight / 2 - cy * next };
    viewRef.current = view;
    setScale(view.scale);
    setTx(view.tx);
    setTy(view.ty);
  }, [selected.length, seats, selectedSet, zoneSeats, zoomCenter]);

  // Al cambiar de zona en la venta, el mapa va a ella. La zona que viene marcada al abrir no
  // mueve nada: al entrar se ve el mapa completo.
  const lastZone = useRef<string | null>(null);
  useEffect(() => {
    if (!seats.length) return;
    const zone = focusZone ?? '';
    if (lastZone.current === null) {
      lastZone.current = zone;
      return;
    }
    if (lastZone.current === zone) return;
    lastZone.current = zone;
    if (zoneSeats.length) frameSeats(zoneSeats);
  }, [focusZone, seats.length, zoneSeats, frameSeats]);

  const fitAll = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const next = fitRef.current;
    const view = {
      scale: next,
      tx: el.clientWidth / 2 - (bounds.minX + bounds.width / 2) * next,
      ty: el.clientHeight / 2 - (bounds.minY + bounds.height / 2) * next,
    };
    viewRef.current = view;
    setScale(view.scale);
    setTx(view.tx);
    setTy(view.ty);
  }, [bounds]);

  // Rueda del mouse: acercar donde está el cursor (listener no pasivo para no mover la página).
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // Arrastrar para mover y pellizcar para acercar. Un toque sin moverse sigue eligiendo asiento.
  const onShellPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button:not([data-seat-canvas])')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      gesture.moved = false;
      startRef.current = { x: e.clientX, y: e.clientY };
    }
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      gesture.moved = true;
    }
  }, []);

  const onShellPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const prev = pointersRef.current.get(e.pointerId);
      if (!prev) return;
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointersRef.current.size >= 2 && pinchRef.current) {
        const [a, b] = [...pointersRef.current.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const v = viewRef.current;
        viewRef.current = { ...v, tx: v.tx + (mid.x - pinchRef.current.mid.x), ty: v.ty + (mid.y - pinchRef.current.mid.y) };
        zoomAt(dist / Math.max(1, pinchRef.current.dist), mid.x - rect.left, mid.y - rect.top);
        pinchRef.current = { dist, mid };
        return;
      }
      const start = startRef.current;
      // Con el mapa completo a la vista, un dedo mueve la página (el navegador hace el scroll).
      if (e.pointerType === 'touch' && viewRef.current.scale <= fitRef.current * 1.02) return;
      if (!gesture.moved && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
      if (!gesture.moved) {
        gesture.moved = true;
        el.setPointerCapture?.(e.pointerId);
      }
      const v = viewRef.current;
      const view = { ...v, tx: v.tx + (e.clientX - prev.x), ty: v.ty + (e.clientY - prev.y) };
      viewRef.current = view;
      setTx(view.tx);
      setTy(view.ty);
    },
    [zoomAt],
  );

  const onShellPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    // El asiento se elige en el pointerup del lienzo, que llega antes; luego se limpia la marca.
    if (pointersRef.current.size === 0) window.setTimeout(() => (gesture.moved = false), 0);
  }, []);

  const counts = useMemo(() => {
    let available = 0;
    let held = 0;
    let sold = 0;
    let unissued = 0;
    for (const s of visibleSeats) {
      const st = statusBySeat[s.id];
      if (st === 'sold') sold += 1;
      else if (st === 'held') held += 1;
      else if (st === 'none') unissued += 1;
      else available += 1;
    }
    return { available, held, sold, unissued, total: visibleSeats.length };
  }, [visibleSeats, statusBySeat]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !seats.length) return;
    const pad = 20;
    const vw = el.clientWidth - pad * 2;
    const vh = el.clientHeight - pad * 2;
    if (vw <= 0 || vh <= 0) return;
    const next = Math.min(vw / bounds.width, vh / bounds.height, 2.4);
    fitRef.current = next;
    setScale(next);
    setTx(el.clientWidth / 2 - (bounds.minX + bounds.width / 2) * next);
    setTy(el.clientHeight / 2 - (bounds.minY + bounds.height / 2) * next);
  }, [bounds, seats.length]);

  useEffect(() => {
    let cancelled = false;
    // Propios de cada evento: compartidos, al cambiar de evento a media carga el mapa nuevo se quedaba gris y sin poder
    // elegir hasta la siguiente vuelta (6 s).
    let inFlight = false;
    let dirty = false;

    async function loadAvailability() {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (inFlight) {
        dirty = true;
        return;
      }
      inFlight = true;
      try {
        const res = await fetch(`${API}/inventory/${eventId}/availability`);
        if (cancelled) return;
        if (!res.ok) {
          setConnError('No pudimos actualizar los asientos. Seguimos intentando.');
          return;
        }
        const data = (await res.json()) as {
          tickets?: Array<{ seatId?: string; status?: string }>;
        };
        const next: Record<string, string> = {};
        for (const t of data.tickets ?? []) {
          if (!t.seatId) continue;
          // Solo «available» se vende. Un boleto reembolsado, revendido, usado o transferido se pintaba libre y al
          // cobrarlo el API lo rechazaba.
          const status = String(t.status ?? '').toLowerCase();
          next[t.seatId] = status === 'available' || status === 'held' ? status : 'sold';
        }
        // Asiento del mapa sin boleto: antes se pintaba como disponible y al apartarlo el API decía
        // «not available». Ahora se ve apagado y no se deja elegir.
        for (const seat of seatsRef.current) {
          if (!next[seat.id]) next[seat.id] = 'none';
        }
        if (!statusesEqual(statusRef.current, next)) {
          setStatusBySeat(next);
        }
        setConnError(null);
      } catch {
        if (!cancelled) {
          setConnError('Sin conexión: los asientos pueden no estar al día.');
        }
      } finally {
        inFlight = false;
        if (!cancelled && dirty) {
          dirty = false;
          void loadAvailability();
        }
      }
    }

    void loadAvailability();
    let es: EventSource | null = null;
    try {
      es = new EventSource(`${API}/inventory/${eventId}/stream`);
      es.onmessage = () => void loadAvailability();
    } catch {
    }
    // Live SSE already pushes updates; poll is a resilient backstop.
    const poll = setInterval(() => void loadAvailability(), 6000);
    const onVis = () => {
      if (!document.hidden) void loadAvailability();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      es?.close();
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [eventId]);

  const onFocus = useCallback((id: string) => setFocusedId(id), []);

  if (!seats.length) {
    return <p className={styles.empty}>Este evento se vende por zona.</p>;
  }

  const loaded = Object.keys(statusBySeat).length > 0;
  const picked = selected.length ? seats.filter((st) => selectedSet.has(st.id)) : [];
  let pickedSummary = '';
  if (picked.length) {
    const names = picked.slice(0, 6).map((st) => st.label).join(', ');
    const more = picked.length > 6 ? ' y ' + (picked.length - 6) + ' más' : '';
    const zones = [...new Set(picked.map((st) => st.sectionName))].join(', ');
    pickedSummary = 'Elegidos: ' + names + more + ' · ' + zones;
  }

  return (
    <div className={styles.wrap}>
      {connError && (
        <p className={styles.connError} role="alert">
          {connError}
        </p>
      )}

      <div className={styles.toolbar}>
        <div className={styles.legend} role="group" aria-label="Leyenda de asientos">
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotAvailable}`} /> Disponibles <em>{loaded ? counts.available.toLocaleString('es-MX') : '—'}</em>
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotSold}`} /> Vendidos <em>{loaded ? counts.sold.toLocaleString('es-MX') : '—'}</em>
          </span>
          {/* Siempre en su lugar: si aparece y desaparece, el mapa brinca bajo el dedo del cajero. */}
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotHeld}`} /> Apartados <em>{loaded ? counts.held.toLocaleString('es-MX') : '—'}</em>
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotSelected}`} /> Elegidos
          </span>
        </div>
        {levels.length > 0 && (
          <div className={styles.levelBar} role="toolbar" aria-label="Niveles">
            <button
              type="button"
              className={levelFilter === 'ALL' ? styles.levelActive : styles.levelBtn}
              onClick={() => setLevelFilter('ALL')}
            >
              Todos
            </button>
            {levels.map((lv) => (
              <button
                key={lv.id}
                type="button"
                className={levelFilter === lv.id ? styles.levelActive : styles.levelBtn}
                onClick={() => setLevelFilter(lv.id)}
              >
                {lv.name}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className={showAdvanced ? styles.levelActive : styles.levelBtn}
          onClick={() => setShowAdvanced((v) => !v)}
          aria-pressed={showAdvanced}
        >
          Opciones
        </button>
        <div className={styles.zoomControls} role="group" aria-label="Acercar el mapa">
          <button type="button" onClick={zoomIn} aria-label="Acercar">
            +
          </button>
          <button type="button" onClick={() => zoomCenter(1 / 1.6)} aria-label="Alejar">
            −
          </button>
          <button type="button" onClick={fitAll} aria-label="Ver todo el mapa">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        </div>
        {showAdvanced ? (
          <>
        <button
          type="button"
          className={heatMode === 'price' ? styles.levelActive : styles.levelBtn}
          onClick={() => toggleHeat('price')}
          aria-pressed={heatMode === 'price'}
          title="Colorea asientos por precio de oferta"
          disabled={!(priceRange.max > 0)}
        >
          Precio
        </button>
        <button
          type="button"
          className={heatMode === 'view' ? styles.levelActive : styles.levelBtn}
          onClick={() => toggleHeat('view')}
          aria-pressed={heatMode === 'view'}
          title="Colorea asientos por calidad de vista"
        >
          Vista
        </button>
        <button
          type="button"
          className={showEgress ? styles.levelActive : styles.levelBtn}
          onClick={() => setShowEgress((v) => !v)}
          aria-pressed={showEgress}
          aria-controls="pos-egress-legend pos-egress-status"
          title="Rutas de salida por sección"
          disabled={!(projected.aisles.length || projected.exits.length || projected.stairs.length)}
        >
          Salidas
        </button>
          </>
        ) : null}
      </div>

      {heatMode === 'price' && priceRange.max > 0 && (
        <div className={styles.priceHeatPanel}>
          <div className={styles.viewHeatBar} aria-hidden>
            <span>${priceRange.min.toLocaleString('es-MX', { maximumFractionDigits: 0 })}</span>
            <div className={styles.priceHeatScale} />
            <span>${priceRange.max.toLocaleString('es-MX', { maximumFractionDigits: 0 })}</span>
          </div>
          {priceRange.max > priceRange.min && (
            <label className={styles.priceFilter}>
              Máx. $
              {((priceCap ?? priceRange.max) || 0).toLocaleString('es-MX', {
                maximumFractionDigits: 0,
              })}
              <input
                type="range"
                min={priceRange.min}
                max={priceRange.max}
                step={Math.max(1, Math.round((priceRange.max - priceRange.min) / 20))}
                value={priceCap ?? priceRange.max}
                onChange={(e) => setPriceCap(Number(e.target.value))}
                aria-label="Precio máximo"
              />
            </label>
          )}
        </div>
      )}
      {heatMode === 'view' && (
        <div className={styles.viewHeatBar} aria-hidden>
          <span>Restringida</span>
          <div className={styles.viewHeatScale} />
          <span>Premium</span>
        </div>
      )}
      {showEgress && (
        <ul id="pos-egress-legend" className={styles.egressLegend} aria-label="Leyenda de salidas">
          <li>
            <span className={`${styles.swatch} ${styles.swatchExit}`} aria-hidden />
            Salida
          </li>
          <li>
            <span className={`${styles.swatch} ${styles.swatchRoute}`} aria-hidden />
            Ruta
          </li>
          <li>
            <span className={`${styles.swatch} ${styles.swatchRouteActive}`} aria-hidden />
            Activa
          </li>
          <li>
            <span className={`${styles.swatch} ${styles.swatchBottleneck}`} aria-hidden />
            Paso angosto
          </li>
        </ul>
      )}
      {showEgress && egressOverlay && (
        <p id="pos-egress-status" className={styles.egressHint} role="status" aria-live="polite">
          {egressOverlay.hasNetwork
            ? `Rutas · ${egressOverlay.paths.length} sec.${
                egressOverlay.clearanceMinutes != null
                  ? ` · ~${egressOverlay.clearanceMinutes.toFixed(1)} min`
                  : ''
              }`
            : 'Este mapa no tiene salidas marcadas'}
        </p>
      )}

      {counts.unissued > 0 && !connError ? (
        <p className={styles.mapStatusWarn} role="status">
          {counts.unissued === counts.total
            ? 'Estos asientos todavía no se pueden vender. Pide al administrador que publique el mapa.'
            : `${counts.unissued.toLocaleString('es-MX')} asientos todavía no se pueden vender. Pide al administrador que vuelva a publicar el mapa.`}
        </p>
      ) : null}
      <div
        ref={viewportRef}
        className={styles.mapShell}
        style={{ touchAction: scale <= fitRef.current * 1.02 ? 'pan-y' : 'none' }}
        onPointerDown={onShellPointerDown}
        onPointerMove={onShellPointerMove}
        onPointerUp={onShellPointerUp}
        onPointerCancel={onShellPointerUp}
      >
        <svg
          className={styles.map}
          role="img"
          aria-label={showEgress ? 'Mapa de asientos con rutas de salida' : 'Mapa de asientos'}
          aria-describedby={showEgress ? 'pos-egress-legend pos-egress-status' : undefined}
        >
          <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
            {(() => {
              // «Escenario» va escrito dentro de su rectángulo: se mueve y acerca con el mapa y
              // ya no flota encima de los botones (capataz r23).
              const st = projected.stage
                ? { x: projected.stage.x, y: projected.stage.y, w: projected.stage.width }
                : {
                    x: bounds.minX + (bounds.width - bounds.width * 0.42) / 2,
                    y: bounds.minY,
                    w: bounds.width * 0.42,
                  };
              return (
                <g>
                  <rect x={st.x} y={st.y} width={st.w} height={18} rx={2} className={styles.stageRect} />
                  <text x={st.x + st.w / 2} y={st.y + 12.5} textAnchor="middle" className={styles.stageText}>
                    Escenario
                  </text>
                </g>
              );
            })()}
            {projected.aisles.map((aisle) => {
              if (levelFilter !== 'ALL' && aisle.levelId && aisle.levelId !== levelFilter) {
                return null;
              }
              return (
                <polyline
                  key={aisle.id}
                  points={aisle.points.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke="rgba(148,163,184,0.4)" className={styles.aisle}
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
            {projected.obstacles.map((obs) => {
              if (levelFilter !== 'ALL' && obs.levelId && obs.levelId !== levelFilter) {
                return null;
              }
              return (
                <polygon
                  key={obs.id}
                  points={obs.points.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="rgba(63,63,70,0.5)" className={styles.obstacle}
                  stroke="rgba(161,161,170,0.45)"
                  strokeWidth={1}
                />
              );
            })}
            {projected.stairs.map((stair) => {
              if (
                levelFilter !== 'ALL' &&
                stair.fromLevelId &&
                stair.toLevelId &&
                stair.fromLevelId !== levelFilter &&
                stair.toLevelId !== levelFilter
              ) {
                return null;
              }
              return (
                <polyline
                  key={stair.id}
                  points={stair.points.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke={seatAccentStroke(0.75)}
                  strokeWidth={12}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="8 5"
                />
              );
            })}
            {projected.exits.map((ex) => {
              if (levelFilter !== 'ALL' && ex.levelId && ex.levelId !== levelFilter) return null;
              if (!ex.points.length) return null;
              const [x, y] = ex.points[0];
              const r = Math.max((ex.width ?? 32) * 0.28, 7);
              return (
                <g key={ex.id} style={{ pointerEvents: 'none' }}>
                  {ex.points.length >= 2 ? (
                    <polyline
                      points={ex.points.map(([px, py]) => `${px},${py}`).join(' ')}
                      fill="none"
                      stroke="rgba(34,197,94,0.5)"
                      strokeWidth={ex.width ?? 28}
                      strokeLinecap="round"
                    />
                  ) : null}
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill="rgba(34,197,94,0.9)"
                    stroke="#14532d" className={styles.exitDot}
                    strokeWidth={1.5}
                  />
                  <text
                    x={x}
                    y={y - r - 3}
                    textAnchor="middle"
                    fontSize={8}
                    fontWeight={700}
                    fill="#bbf7d0" className={styles.exitText}
                  >
                    {ex.label ?? 'Salida'}
                  </text>
                </g>
              );
            })}
            {showEgress &&
              egressOverlay?.paths.map((path) => {
                const active = path.sectionId === highlightEgressSectionId;
                return (
                  <polyline
                    key={`egress-${path.sectionId}`}
                    points={path.points.map(([x, y]) => `${x},${y}`).join(' ')}
                    fill="none"
                    stroke={active ? '#f472b6' : 'rgba(244,114,182,0.4)'}
                    strokeWidth={active ? 5 : 2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={active ? '10 6' : '6 5'}
                    opacity={active ? 0.95 : 0.55}
                    style={{ pointerEvents: 'none' }}
                  />
                );
              })}
            {showEgress &&
              egressOverlay?.bottlenecks.map((b) => (
                <polyline
                  key={`bn-${b.edgeId}`}
                  points={b.points.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke={seatAccentStroke(0.9)}
                  strokeWidth={6}
                  strokeLinecap="round"
                  opacity={0.85}
                  style={{ pointerEvents: 'none' }}
                />
              ))}

            {projected.furniture.map((item) => {
              if (levelFilter !== 'ALL' && item.levelId && item.levelId !== levelFilter) {
                return null;
              }
              if (item.type === 'led') {
                return (
                  <g
                    key={item.id}
                    transform={`translate(${item.x} ${item.y})`}
                    style={{ pointerEvents: 'none' }}
                  >
                    <rect
                      x={-26}
                      y={-8}
                      width={52}
                      height={16}
                      rx={2}
                      fill="#1a0510" className={styles.ledBox}
                      stroke="#be123c"
                      strokeWidth={1}
                    />
                    <rect x={-22} y={-5} width={44} height={10} rx={1} fill="#be123c" opacity={0.55} />
                    <text y={-12} textAnchor="middle" fontSize={7} fontWeight={700} fill="#fda4af" className={styles.ledText}>
                      LED
                    </text>
                  </g>
                );
              }
              if (item.type === 'speaker') {
                return (
                  <g
                    key={item.id}
                    transform={`translate(${item.x} ${item.y})`}
                    style={{ pointerEvents: 'none' }}
                  >
                    <rect
                      x={-7}
                      y={-10}
                      width={14}
                      height={20}
                      rx={2}
                      fill="#0f0f12" className={styles.speakerBox}
                      stroke="#404040"
                      strokeWidth={1}
                    />
                    <circle cx={0} cy={-4} r={3.4} fill="#27272a" className={styles.speakerDot} />
                    <circle cx={0} cy={5} r={2.4} fill="#27272a" className={styles.speakerDot} />
                  </g>
                );
              }
              if (item.type === 'door') {
                return (
                  <g
                    key={item.id}
                    transform={`translate(${item.x} ${item.y})`}
                    style={{ pointerEvents: 'none' }}
                  >
                    <rect
                      x={-10}
                      y={-4}
                      width={20}
                      height={8}
                      rx={1}
                      fill="rgba(34,197,94,0.35)"
                      stroke="#22c55e"
                      strokeWidth={1.2}
                    />
                    <text y={-8} textAnchor="middle" fontSize={7} fill="#86efac" className={styles.doorText} fontWeight={700}>
                      Puerta
                    </text>
                  </g>
                );
              }
              return null;
            })}

            {(map.venue?.focusPoints ?? []).map((f) => {
              if (levelFilter !== 'ALL' && f.levelId && f.levelId !== levelFilter) return null;
              return (
                <g key={f.id} style={{ pointerEvents: 'none' }}>
                  <circle
                    cx={f.x}
                    cy={f.y}
                    r={6}
                    fill="rgba(250,250,250,0.92)"
                    stroke="#e11d48"
                    strokeWidth={2}
                  />
                  <text
                    x={f.x}
                    y={f.y - 10}
                    textAnchor="middle"
                    fontSize={8}
                    fontWeight={700}
                    fill="#fecdd3" className={styles.focusText}
                  >
                    {f.label ?? 'Foco'}
                  </text>
                </g>
              );
            })}

            {map.sections.map((sec) => {
              if (!sec.seats.length) return null;
              if (levelFilter !== 'ALL' && (sec.levelId ?? '') !== levelFilter) return null;
              const xs = sec.seats.map((s) => s.x);
              const ys = sec.seats.map((s) => s.y);
              const lx = (Math.min(...xs) + Math.max(...xs)) / 2;
              const ly = Math.min(...ys) - 16;
              return (
                <text
                  key={sec.id}
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  className={styles.sectionLabel}
                  fill={sec.color || '#a1a1aa'}
                >
                  {sec.name}
                </text>
              );
            })}

            {!useCanvas &&
              scale >= NUMBERS_MIN_SCALE &&
              rowMarks.map((m) => (
                <text key={m.key} x={m.x} y={m.y} textAnchor="end" dominantBaseline="middle" className={styles.rowLabel}>
                  {m.row}
                </text>
              ))}
            {!useCanvas && (
              <SvgSeatLayer
                seats={seats}
                statusBySeat={statusBySeat}
                selectedSet={selectedSet}
                heatMode={heatMode}
                priceRange={priceRange}
                priceCap={activeCap}
                sightlineBySeat={sightlineBySeat}
                onFocus={onFocus}
                onToggle={onToggle}
                levelFilter={levelFilter}
                showNumbers={scale >= NUMBERS_MIN_SCALE}
              />
            )}
          </g>
        </svg>

        {useCanvas && (
          <CanvasSeatLayer
            seats={seats}
            statusBySeat={statusBySeat}
            selectedSet={selectedSet}
            heatMode={heatMode}
            priceRange={priceRange}
            priceCap={activeCap}
            sightlineBySeat={sightlineBySeat}
            focusedId={focusedId}
            onFocus={onFocus}
            onToggle={onToggle}
            onZoomTo={zoomAt}
            scale={scale}
            tx={tx}
            ty={ty}
            levelFilter={levelFilter}
          />
        )}
      </div>

      {/* Lo elegido, no el último asiento tocado (antes mostraba uno vendido si lo tocabas). */}
      <p className={pickedSummary ? styles.focusHint : 'ebt-sr-only'} aria-live="polite">
        {pickedSummary || 'Con teclado: flechas para moverte por el mapa y Enter para elegir un asiento.'}
      </p>
    </div>
  );
});
