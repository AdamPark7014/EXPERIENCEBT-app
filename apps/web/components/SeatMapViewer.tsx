'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  calculateSightlines,
  computeMapBounds,
  flatSeats,
  normalizeSeatMap,
  resolveGeometry,
  resolveOfferForSection,
} from '@boletera/venue-engine';
import { moneyAuto, plural } from '@/lib/format';
import type { Lugares } from '@/lib/lugares';
import { GpuViewport } from './seatmap/GpuViewport';
import type { SeatMapOffer } from './seatmap/types';
import styles from './SeatMapViewer.module.scss';

export type { SelectedSeatInfo } from './seatmap/types';

/** Los tramos del mismo nombre son una sola zona para quien compra: antes salían diez botones «VIP» iguales. */
type Zona = { clave: string; nombre: string; color: string; precio: number; tramos: string[] };

export function SeatMapViewer({
  mapData,
  lugares,
  connError = null,
  selected,
  onToggle,
  offers = [],
  maxSelect = 8,
  currency = 'MXN',
  focusZone,
}: {
  mapData: unknown;
  /** Inventario en vivo; `null` mientras no se ha podido leer. */
  lugares: Lugares | null;
  connError?: string | null;
  selected: string[];
  onToggle: (seatId: string) => void;
  offers?: SeatMapOffer[];
  maxSelect?: number;
  currency?: string;
  focusZone?: string | null;
}) {
  const map = useMemo(() => resolveGeometry(normalizeSeatMap(mapData)).map, [mapData]);
  const seats = useMemo(() => flatSeats(map), [map]);
  const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);

  const [zona, setZona] = useState<string | null>(null);
  const [nivel, setNivel] = useState<string | null>(null);
  const [verVista, setVerVista] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [filaElegida, setFilaElegida] = useState('');

  const { zonas, precioDe } = useMemo(() => {
    const porClave = new Map<string, Zona>();
    const precioDe = new Map<string, number | null>();
    for (const sec of map.sections) {
      const offer = resolveOfferForSection(offers, sec.slug, sec.name);
      const precio = offer ? Number(offer.basePrice) : null;
      precioDe.set(sec.id, precio);
      // Las zonas de pie no tienen butacas que elegir: se compran por cantidad desde «Zonas y precios».
      if (!sec.seats.length || precio === null) continue;
      const nombre = offer?.name || sec.name;
      const clave = nombre.toLowerCase();
      const z = porClave.get(clave);
      if (z) z.tramos.push(sec.id);
      else porClave.set(clave, { clave, nombre, color: sec.color ?? '#5b9fd4', precio, tramos: [sec.id] });
    }
    return { zonas: [...porClave.values()], precioDe };
  }, [map.sections, offers]);

  const niveles = useMemo(() => {
    const conButacas = new Set(map.sections.filter((s) => s.seats.length).map((s) => s.levelId));
    return (map.venue?.levels ?? []).filter((l) => conButacas.has(l.id)).sort((a, b) => a.zIndex - b.zIndex);
  }, [map]);

  // «Zonas y precios» abre el mapa ya acercado a la zona elegida.
  useEffect(() => {
    if (!focusZone) return;
    const busca = focusZone.toLowerCase();
    const sec = map.sections.find((s) => s.seats.length && (s.slug.toLowerCase() === busca || s.name.toLowerCase() === busca));
    const z = sec && zonas.find((x) => x.tramos.includes(sec.id));
    if (z) setZona(z.clave);
  }, [focusZone, map.sections, zonas]);

  const tramos = useMemo(() => {
    const deZona = zona ? new Set(zonas.find((z) => z.clave === zona)?.tramos) : null;
    return map.sections.filter((s) => s.seats.length && (!deZona || deZona.has(s.id)) && (!nivel || s.levelId === nivel));
  }, [map.sections, zona, zonas, nivel]);

  const encuadre = useMemo(
    () => (zona || nivel) && tramos.length ? computeMapBounds({ ...map, venue: undefined, sections: tramos }, 28) : null,
    [map, tramos, zona, nivel],
  );

  const apagados = useMemo(() => {
    const visibles = new Set(tramos.map((s) => s.id));
    return new Set(
      seats.filter((s) => !lugares || !visibles.has(s.sectionId) || s.visibility?.blocked).map((s) => s.id),
    );
  }, [seats, tramos, lugares]);

  const vistaPorAsiento = useMemo(() => {
    if (!verVista) return null;
    return Object.fromEntries(calculateSightlines(resolveGeometry(map), {}).scores.map((s) => [s.seatId, s.score]));
  }, [verVista, map]);

  /** Por qué no se puede elegir; `null` si sí se puede. */
  const motivo = useCallback(
    (id: string): string | null => {
      if (selected.includes(id)) return null;
      const seat = seatById.get(id);
      if (!lugares) return 'Estamos cargando los lugares libres.';
      if (!seat || seat.visibility?.blocked || precioDe.get(seat.sectionId) == null) return 'Ese lugar no está a la venta.';
      if (lugares[id] === 'held') return `El asiento ${seat.label} lo está comprando alguien más.`;
      if (lugares[id] !== 'available') return `El asiento ${seat.label} ya se vendió.`;
      if (selected.length >= maxSelect) return `Puedes llevar hasta ${plural(maxSelect, 'boleto')}. Quita uno para cambiarlo.`;
      return null;
    },
    [selected, seatById, lugares, precioDe, maxSelect],
  );

  function elige(id: string) {
    const no = motivo(id);
    setAviso(no);
    if (!no) onToggle(id);
  }

  /** Filas con lugar, para elegir sin el mapa: teclado, lector de pantalla o quien sabe su fila. */
  const filas = useMemo(() => {
    if (!lugares) return [];
    const out: { clave: string; nombre: string; libres: typeof seats }[] = [];
    const cuenta = new Map<string, number>();
    for (const sec of tramos) {
      const n = (cuenta.get(sec.name) ?? 0) + 1;
      cuenta.set(sec.name, n);
      const repetido = tramos.some((s) => s !== sec && s.name === sec.name);
      const porFila = new Map<string, typeof seats>();
      for (const { id } of sec.seats) {
        const seat = seatById.get(id);
        if (!seat || seat.visibility?.blocked || lugares[id] !== 'available' || precioDe.get(sec.id) == null) continue;
        const fila = seat.row ?? '';
        porFila.set(fila, [...(porFila.get(fila) ?? []), seat]);
      }
      for (const [fila, libres] of porFila) {
        libres.sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true }));
        out.push({
          clave: `${sec.id}|${fila}`,
          nombre: [sec.name, repetido ? `bloque ${n}` : '', fila ? `fila ${fila}` : ''].filter(Boolean).join(' · '),
          libres,
        });
      }
    }
    return out;
  }, [tramos, lugares, seatById, precioDe]);
  const fila = filas.find((f) => f.clave === filaElegida);

  if (!seats.length) return <p className={styles.empty}>Mapa no disponible para este evento.</p>;

  const mirado = hoverId ? seatById.get(hoverId) : undefined;
  const precioMirado = mirado ? precioDe.get(mirado.sectionId) : null;
  const linea = mirado
    ? `${mirado.sectionName} · ${mirado.label}${precioMirado ? ` · ${moneyAuto(precioMirado, currency)}` : ''}`
    : null;

  return (
    <div className={styles.wrap}>
      {connError && (
        <p className={styles.connError} role="alert">
          {connError}
        </p>
      )}

      {(zonas.length > 1 || niveles.length > 1) && (
        <div className={styles.filtros}>
          {zonas.length > 1 && (
            <div className={styles.sections} role="group" aria-label="Zona">
              <button type="button" className={zona ? styles.sec : styles.secActive} aria-pressed={!zona} onClick={() => setZona(null)}>
                Todas
              </button>
              {zonas.map((z) => (
                <button
                  key={z.clave}
                  type="button"
                  className={zona === z.clave ? styles.secActive : styles.sec}
                  aria-pressed={zona === z.clave}
                  onClick={() => setZona(z.clave)}
                >
                  <i style={{ background: z.color }} />
                  {z.nombre}
                  {z.precio > 0 && <em>{moneyAuto(z.precio, currency)}</em>}
                </button>
              ))}
            </div>
          )}
          {niveles.length > 1 && (
            <label className={styles.nivel}>
              Nivel
              <select value={nivel ?? ''} onChange={(e) => setNivel(e.target.value || null)}>
                <option value="">Todos</option>
                {niveles.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <GpuViewport
        map={map}
        selected={selected}
        lugares={lugares}
        vistaPorAsiento={vistaPorAsiento}
        apagados={apagados}
        encuadre={encuadre}
        onHover={setHoverId}
        onToggle={elige}
      >
        {(acercado) => {
          const guia = !lugares
            ? connError ? null : 'Cargando lugares libres…'
            : selected.length
              ? null
              : acercado ? 'Toca tu asiento' : 'Toca una zona para acercarte';
          const texto = linea ?? aviso ?? guia;
          return texto ? (
            <p className={styles.hint} data-aviso={(!linea && aviso) || undefined}>
              {texto}
            </p>
          ) : null;
        }}
      </GpuViewport>

      <p className={styles.srOnly} role="status">
        {aviso}
      </p>

      <div className={styles.pie}>
        {verVista ? (
          <div className={styles.vista}>
            <span>Se ve poco</span>
            <div className={styles.viewHeatScale} aria-hidden />
            <span>Se ve mejor</span>
          </div>
        ) : (
          <ul className={styles.legend} aria-label="Colores del mapa">
            <li>
              <span className={styles.dots} aria-hidden>
                {zonas.slice(0, 3).map((z) => (
                  <i key={z.clave} style={{ background: z.color }} />
                ))}
              </span>
              Libre
            </li>
            <li>
              <i className={styles.dotOcupado} aria-hidden /> Ocupado
            </li>
            <li>
              <i className={styles.dotTuyo} aria-hidden /> Tuyo
            </li>
          </ul>
        )}
        <button type="button" className={styles.vistaBtn} aria-pressed={verVista} onClick={() => setVerVista((v) => !v)}>
          Qué tan bien se ve
        </button>
      </div>

      <details className={styles.lista}>
        <summary>Elegir por fila, sin el mapa</summary>
        <div>
          <label>
            Fila
            <select value={fila?.clave ?? ''} onChange={(e) => setFilaElegida(e.target.value)} disabled={!filas.length}>
              <option value="">{lugares ? (filas.length ? 'Elige una fila' : 'Sin lugares libres') : 'Cargando…'}</option>
              {filas.map((f) => (
                <option key={f.clave} value={f.clave}>
                  {f.nombre} ({plural(f.libres.length, 'libre')})
                </option>
              ))}
            </select>
          </label>
          {fila && (
            <ul className={styles.butacas} aria-label={`Asientos libres en ${fila.nombre}`}>
              {fila.libres.map((s) => (
                <li key={s.id}>
                  <button type="button" aria-pressed={selected.includes(s.id)} onClick={() => elige(s.id)}>
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* Fuera del mapa el aviso no se alcanza a ver: se repite junto a la lista. */}
          {fila && aviso && <p className={styles.avisoLista} aria-hidden>{aviso}</p>}
        </div>
      </details>
    </div>
  );
}
