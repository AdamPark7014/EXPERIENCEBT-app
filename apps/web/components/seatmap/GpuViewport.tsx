'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { SeatMapBounds, SeatMapData } from '@boletera/shared';
import { SeatMapRenderer, type SeatRenderStatus } from '@boletera/venue-engine/render';
import type { Lugares } from '@/lib/lugares';
import styles from '../SeatMapViewer.module.scss';

/** Una butaca de menos de este radio en pantalla no se puede atinar: el toque acerca en vez de elegir. */
const RADIO_ELEGIBLE = 7;
const RADIO_AL_ACERCAR = 13;
const MARGEN = 24;

export type GpuViewportProps = {
  map: SeatMapData;
  selected: readonly string[];
  lugares: Lugares | null;
  /** Qué tan bien se ve (0 a 1) por asiento; `null` pinta cada zona de su color. */
  vistaPorAsiento: Readonly<Record<string, number>> | null;
  apagados: ReadonlySet<string>;
  /** Parte del mapa a la que se acerca; `null` es todo el lugar. */
  encuadre: SeatMapBounds | null;
  onHover: (seatId: string | null) => void;
  onToggle: (seatId: string) => void;
  /** Lo que va encima del mapa; recibe si está acercado. */
  children?: (acercado: boolean) => ReactNode;
};

type Punto = { x: number; y: number };

/** Mapa de butacas en WebGL2, o Canvas2D si no hay. `destroy()` al salir libera la GPU. */
export function GpuViewport({ map, selected, lugares, vistaPorAsiento, apagados, encuadre, onHover, onToggle, children }: GpuViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<SeatMapRenderer | null>(null);
  const dedos = useRef(new Map<number, Punto>());
  const gesto = useRef<{ inicio: Punto; movido: boolean; t: number; vx: number; vy: number } | null>(null);
  const encuadreRef = useRef(encuadre);
  encuadreRef.current = encuadre;
  /** Con todo el lugar a la vista, deslizar el dedo mueve la página; acercado, mueve el mapa. */
  const [acercado, setAcercado] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const renderer = new SeatMapRenderer({ background: '#0a0a0c', minZoom: 0.02, maxZoom: 12, seatRadius: 6, alwaysSeats: true });
    renderer.mount(canvas);
    renderer.setLayerVisibility('grid', false);
    renderer.setLayerVisibility('guides', false);
    rendererRef.current = renderer;

    // React registra la rueda como pasiva y no deja frenarla. Sola mueve la página; con Ctrl (o el gesto del
    // panel táctil, que llega igual) acerca el mapa.
    const rueda = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      renderer.camera.zoomAtScreen({ x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-e.deltaY * 0.004));
      revisaAcercado();
    };
    host.addEventListener('wheel', rueda, { passive: false });
    return () => {
      host.removeEventListener('wheel', rueda);
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.setScene(map, { colorMode: 'zone' });
  }, [map]);

  useEffect(() => {
    const renderer = rendererRef.current;
    const scene = renderer?.getScene();
    if (!renderer || !scene) return;
    const elegidos = new Set(selected);
    const estados: Record<string, SeatRenderStatus> = {};
    for (const id of scene.seatIds) {
      // Sin boleto en el inventario no se vende: antes salía libre y fallaba al apartarlo.
      if (elegidos.has(id)) estados[id] = 'selected';
      else if (apagados.has(id)) estados[id] = 'dimmed';
      else estados[id] = lugares?.[id] === 'available' ? 'available' : 'sold';
    }
    renderer.setColorMode(vistaPorAsiento ? 'sightline' : 'zone', {
      statusBySeatId: estados,
      sightlineBySeatId: vistaPorAsiento ?? undefined,
      selectedIds: elegidos,
    });
    renderer.setInteractionOverlay({ selectedIds: elegidos, hoverSeatId: null });
  }, [map, selected, lugares, apagados, vistaPorAsiento]);

  /** Zoom con el que cabe todo el lugar. */
  function zoomCompleto() {
    const r = rendererRef.current;
    const b = r?.getScene()?.bounds;
    if (!r || !b) return 1;
    return Math.min((r.camera.width - MARGEN * 2) / Math.max(1, b.maxX - b.minX), (r.camera.height - MARGEN * 2) / Math.max(1, b.maxY - b.minY));
  }

  function revisaAcercado(zoom = rendererRef.current?.camera.zoom ?? 1) {
    setAcercado(zoom > zoomCompleto() * 1.15);
  }

  function encuadra(animado: boolean) {
    const r = rendererRef.current;
    const scene = r?.getScene();
    if (!r || !scene) return;
    r.camera.fitToBounds(encuadreRef.current ?? scene.bounds, MARGEN, animado);
    const b = encuadreRef.current;
    setAcercado(Boolean(b) && (scene.bounds.maxX - scene.bounds.minX) / Math.max(1, b!.maxX - b!.minX) > 1.15);
  }

  useEffect(() => {
    encuadra(true);
  }, [map, encuadre]);

  // Al girar el teléfono o cambiar el ancho, el mapa se vuelve a acomodar.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let ancho = host.clientWidth;
    const ro = new ResizeObserver(() => {
      if (Math.abs(host.clientWidth - ancho) < 2) return;
      ancho = host.clientWidth;
      requestAnimationFrame(() => encuadra(false));
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  function enMapa(e: { clientX: number; clientY: number }): Punto {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function acercaA(p: Punto) {
    const r = rendererRef.current;
    const scene = r?.getScene();
    if (!r || !scene) return;
    const w = r.camera.screenToWorld(p);
    const zoom = Math.max(RADIO_AL_ACERCAR / scene.seatRadius, r.camera.zoom);
    r.camera.setState({ x: w.x, y: w.y, zoom }, true);
    revisaAcercado(zoom);
  }

  function baja(e: ReactPointerEvent) {
    if (e.button !== 0 || !rendererRef.current) return;
    rendererRef.current.camera.stopInertia();
    dedos.current.set(e.pointerId, enMapa(e));
    // Un segundo dedo convierte el gesto en acercar: al soltarlo no se elige ningún asiento.
    gesto.current = { inicio: enMapa(e), movido: dedos.current.size > 1, t: e.timeStamp, vx: 0, vy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function mueve(e: ReactPointerEvent) {
    const r = rendererRef.current;
    if (!r) return;
    const p = enMapa(e);
    const antes = dedos.current.get(e.pointerId);
    const g = gesto.current;
    if (!antes || !g) {
      if (e.pointerType !== 'mouse') return;
      const hit = r.hitTest(p);
      onHover(hit?.seatId ?? null);
      r.setInteractionOverlay({ selectedIds: selected, hoverSeatId: hit?.seatId ?? null });
      return;
    }
    if (dedos.current.size === 2) {
      const [id] = [...dedos.current.keys()].filter((k) => k !== e.pointerId);
      const otro = dedos.current.get(id)!;
      const d0 = Math.hypot(antes.x - otro.x, antes.y - otro.y);
      const d1 = Math.hypot(p.x - otro.x, p.y - otro.y);
      r.camera.panByScreen((p.x - antes.x) / 2, (p.y - antes.y) / 2);
      const centro = { x: (p.x + otro.x) / 2, y: (p.y + otro.y) / 2 };
      const minimo = zoomCompleto() * 0.8;
      if (d0 > 0) r.camera.zoomAtScreen(centro, Math.max(minimo / r.camera.zoom, d1 / d0));
    } else {
      if (!g.movido && Math.hypot(p.x - g.inicio.x, p.y - g.inicio.y) <= (e.pointerType === 'mouse' ? 4 : 9)) return;
      g.movido = true;
      const dt = Math.max(1, e.timeStamp - g.t);
      r.camera.panByScreen(p.x - antes.x, p.y - antes.y);
      g.vx = (p.x - antes.x) / dt;
      g.vy = (p.y - antes.y) / dt;
      g.t = e.timeStamp;
    }
    dedos.current.set(e.pointerId, p);
  }

  function suelta(e: ReactPointerEvent, cancelado = false) {
    const r = rendererRef.current;
    const g = gesto.current;
    const eraPellizco = dedos.current.size > 1;
    if (!dedos.current.delete(e.pointerId) || !r || !g) return;
    if (eraPellizco) {
      revisaAcercado();
      gesto.current = { ...g, movido: true, t: e.timeStamp, vx: 0, vy: 0 };
      return;
    }
    gesto.current = null;
    // El navegador cancela el toque cuando lo usa para mover la página: no es una elección.
    if (cancelado) return;
    if (g.movido) {
      if (e.timeStamp - g.t < 80) r.camera.settleInertia(-g.vx / r.camera.zoom, -g.vy / r.camera.zoom);
      return;
    }
    const scene = r.getScene();
    if (!scene) return;
    const p = enMapa(e);
    const lejos = scene.seatRadius * r.camera.zoom < RADIO_ELEGIBLE;
    const hit = r.hitTest(p, 'screen', lejos ? 28 : e.pointerType === 'mouse' ? 0 : 18);
    if (!hit) return;
    if (lejos) acercaA(p);
    else onToggle(hit.seatId);
  }

  function acerca(factor: number) {
    const r = rendererRef.current;
    if (!r) return;
    const zoom = Math.max(zoomCompleto() * 0.8, r.camera.zoom * factor);
    r.camera.zoomAtScreen({ x: r.camera.width / 2, y: r.camera.height / 2 }, zoom / r.camera.zoom, true);
    revisaAcercado(zoom);
  }

  return (
    <div className={styles.marco}>
      <div
        ref={hostRef}
        className={styles.viewport}
        data-seatmap-viewport
        data-acercado={acercado || undefined}
        onPointerDown={baja}
        onPointerMove={mueve}
        onPointerUp={(e) => suelta(e)}
        onPointerCancel={(e) => suelta(e, true)}
        onPointerLeave={() => {
          onHover(null);
          rendererRef.current?.setInteractionOverlay({ selectedIds: selected, hoverSeatId: null });
        }}
      >
        {/* El mapa ya dibuja su escenario con nombre; el letrero solo hace falta cuando no lo trae. */}
        {map.venue?.stage ? null : (
          <div className={styles.stageBanner}>
            <span>Escenario</span>
          </div>
        )}
        <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label="Mapa de asientos. Para elegir con el teclado usa «Elegir por fila»." />
      </div>
      {children?.(acercado)}
      <div className={styles.zoomBtns}>
        <button type="button" onClick={() => acerca(1.6)} aria-label="Acercar el mapa">
          +
        </button>
        <button type="button" onClick={() => acerca(1 / 1.6)} aria-label="Alejar el mapa">
          −
        </button>
        {acercado && (
          <button type="button" onClick={() => {
            const r = rendererRef.current;
            const scene = r?.getScene();
            if (!r || !scene) return;
            r.camera.fitToBounds(scene.bounds, MARGEN, true);
            setAcercado(false);
          }}>
            Ver todo
          </button>
        )}
      </div>
    </div>
  );
}
