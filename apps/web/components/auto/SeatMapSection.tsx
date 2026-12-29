'use client';

import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useRouter } from 'next/navigation';
import {
  readSeatMap,
  saleZonesFromMap,
  saleZonesSinMapa,
  type SaleZone,
  type SaleZoneOffer,
  type SeatMapData,
  type ZonaDelMapa,
} from '@boletera/shared';
import type { EventZoneStageProps, Venue3DCameraHandle } from '@boletera/venue-stage';
import { api } from '@/lib/api';
import { ZonePlan } from '../seatmap/ZonePlan';
import { ELEGIR_LUGAR } from './BarraRutas';
import styles from './SeatMapSection.module.scss';

/** Evento con su mapa completo (`GET /discovery/events/:slug`). */
export interface SeatMapSectionEvent {
  metadata?: unknown;
  seatMap?: { snapshotData?: unknown } | null;
  offers?: SaleZoneOffer[] | null;
  sale?: { canPurchase?: boolean } | null;
}

export interface SeatMapSectionProps {
  /** Zonas del mapa (`saleZones` de la API) y sus boletos: la lista sale completa con la página. */
  zonas: readonly ZonaDelMapa[];
  offers: readonly SaleZoneOffer[];
  /** De dónde se baja el mapa con sus asientos (hasta 3 MB): solo al acercarse la sección. */
  rutaMapa: string;
  /** Ancla de la sección (para el menú de la página). */
  id?: string;
  title?: string;
  intro?: string;
  /** Color de marca del evento (hex): pinta la escena 3D. */
  accent?: string | null;
  /** Nombre corto del evento para la cinta LED del recinto. */
  sign?: string | null;
  /** Arte del evento: sale en la pantalla del escenario. */
  poster?: string | null;
  /** Ruta de compra (por omisión `/boletos`, que lee `?zona=`). */
  basePath?: string;
  /** Qué trae cada zona, por nombre («VIP» → «Acceso rápido, barra y baños propios»). */
  detalles?: Record<string, string>;
}

const KIND: Record<SaleZone['kind'], string> = {
  seated: 'Butaca numerada',
  standing: 'De pie',
  tables: 'Lugar en mesa',
};

function money(n: number) {
  return `$${n.toLocaleString('es-MX', { maximumFractionDigits: 0 })}`;
}

function canWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Datos limitados o señal lenta: la escena 3D pesa casi 1 MB, así que ahí se baja solo si la piden con «3D». */
function redCorta(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(c?.saveData || /(^|-)[23]g$/.test(c?.effectiveType ?? ''));
}

const enTelefono = () => window.matchMedia('(max-width: 759px)').matches;

/**
 * «Elige desde dónde lo vives» (maqueta aprobada el 21-12-2026): el recinto en 3D a todo el ancho con las zonas y su
 * precio al lado. Tocar una zona te sienta ahí; la compra es otro toque. En el teléfono la página enseña el recinto
 * en una tarjeta y al tocarlo (o «Elegir lugar») la misma sección pasa a pantalla completa, sin volver a cargar la
 * escena. Si el evento vende solo por acceso general (la Feria) o no tiene mapa, no dibuja nada.
 */
export function SeatMapSection({
  zonas,
  offers,
  rutaMapa,
  id = 'mapa',
  title = 'Elige desde dónde lo vives',
  intro = 'Toca una zona y siéntate ahí antes de comprar.',
  accent,
  sign,
  poster,
  basePath,
  detalles,
}: SeatMapSectionProps) {
  const router = useRouter();
  const [map, setMap] = useState<SeatMapData | null>(null);
  const [sinMapa, setSinMapa] = useState(false);
  const zones = useMemo(
    () => (map ? saleZonesFromMap(map, offers, { basePath }) : saleZonesSinMapa(zonas, offers, { basePath })),
    [map, zonas, offers, basePath],
  );

  const [view, setView] = useState<'3d' | 'plano'>('plano');
  const [can3d, setCan3d] = useState(false);
  const [near, setNear] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [Stage, setStage] = useState<ComponentType<EventZoneStageProps> | null>(null);
  const [failed, setFailed] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<Venue3DCameraHandle | null>(null);
  // Zona elegida con un toque. Tocar no compra: un dedo que giraba el recinto no te saca de la página.
  const [picked, setPicked] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  // Al elegir zona la cámara se sienta ahí: «así se ve desde tu lugar». Se puede volver a la sala.
  const [fromZone, setFromZone] = useState(false);
  const [going, setGoing] = useState(false);
  const [qty, setQty] = useState(1);
  const [amplia, setAmplia] = useState(false);
  const cajaRef = useRef<HTMLDialogElement>(null);
  const [telefono, setTelefono] = useState(false);
  useEffect(() => {
    const medir = () => setTelefono(enTelefono());
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, []);

  // La misma caja, en su lugar o a pantalla completa: `showModal` la sube sin desmontar la escena 3D.
  const ampliar = () => {
    const d = cajaRef.current;
    if (!d || amplia) return;
    d.removeAttribute('open');
    d.showModal();
    setAmplia(true);
  };
  useEffect(() => {
    const abrir = () => {
      if (enTelefono()) {
        setFromZone(true);
        ampliar();
      } else boxRef.current?.scrollIntoView({ block: 'center' });
    };
    window.addEventListener(ELEGIR_LUGAR, abrir);
    return () => window.removeEventListener(ELEGIR_LUGAR, abrir);
  });
  useEffect(() => {
    if (!amplia) return;
    const html = document.documentElement;
    const antes = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = antes;
    };
  }, [amplia]);

  // 3D solo si el navegador puede y la persona no pidió menos movimiento; si no, el plano.
  useEffect(() => {
    const ok = canWebGL();
    setCan3d(ok);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ok && !calm && !redCorta()) setView('3d');
    // En el teléfono la tarjeta ya enseña cómo se ve sentado, no el recinto de lejos.
    if (enTelefono()) setFromZone(true);
  }, []);

  // El mapa y la escena pesan: se bajan cuando la sección está por entrar a la pantalla.
  useEffect(() => {
    const el = boxRef.current;
    if (!el || near) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      // En el teléfono el recinto empieza justo bajo la primera pantalla: se espera a que lo asomen, para que
      // quien solo ve la portada no gaste datos en el 3D.
      { rootMargin: enTelefono() ? '0px 0px -48px' : '600px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near || map || sinMapa) return;
    let alive = true;
    api<SeatMapSectionEvent>(rutaMapa)
      .then((e) => {
        if (!alive) return;
        const leido = readSeatMap(e.seatMap?.snapshotData);
        if (leido) setMap(leido);
        else setSinMapa(true);
      })
      .catch(() => alive && setSinMapa(true));
    return () => {
      alive = false;
    };
  }, [near, map, sinMapa, rutaMapa]);

  useEffect(() => {
    if (view !== '3d' || !near || Stage || failed) return;
    let alive = true;
    import('@boletera/venue-stage')
      .then((m) => alive && setStage(() => m.EventZoneStage))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [view, near, Stage, failed]);

  // En la página la rueda baja la página, no acerca el recinto: se queda aquí, antes de llegar a la escena. Acercar es con
  // Ctrl + rueda (o el pellizco del panel táctil), los botones o dos dedos; a pantalla completa la rueda sola también acerca.
  useEffect(() => {
    const el = boxRef.current;
    if (!el || amplia) return;
    const rueda = (e: WheelEvent) => {
      if (!e.ctrlKey) e.stopPropagation();
    };
    el.addEventListener('wheel', rueda, { capture: true, passive: true });
    return () => el.removeEventListener('wheel', rueda, { capture: true });
  }, [amplia]);

  if (!zones.length) return null;

  const ordered = [...zones].sort((a, b) => b.price - a.price);
  const libres = ordered.filter((z) => !z.soldOut);
  const pickedZone = libres.find((z) => z.zone === picked) ?? libres[0] ?? null;
  const tope = Math.max(1, Math.min(10, pickedZone?.remaining ?? 10));
  const cuantos = Math.min(qty, tope);
  const elegir = (zone: string) => {
    setPicked(zone);
    setFromZone(true);
    if (enTelefono()) ampliar();
  };
  const detalleDe = (z: SaleZone) => {
    const n = z.name.toLocaleLowerCase('es-MX');
    const k = Object.keys(detalles ?? {}).find((d) => n === d || n.startsWith(`${d} `));
    return (k && detalles![k]) || KIND[z.kind];
  };
  const cam = (fn: (c: Venue3DCameraHandle) => void) => {
    if (cameraRef.current) fn(cameraRef.current);
  };
  const STEP = Math.PI / 8;
  // Con el foco en la escena: flechas giran, + y − acercan y alejan, 0 o Inicio regresan.
  const onSceneKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const act: Record<string, () => void> = {
      ArrowLeft: () => cam((c) => c.rotate(-STEP)),
      ArrowRight: () => cam((c) => c.rotate(STEP)),
      ArrowUp: () => cam((c) => c.zoom(0.82)),
      ArrowDown: () => cam((c) => c.zoom(1.22)),
      '+': () => cam((c) => c.zoom(0.82)),
      '=': () => cam((c) => c.zoom(0.82)),
      '-': () => cam((c) => c.zoom(1.22)),
      '0': () => cam((c) => c.reset()),
      Home: () => cam((c) => c.reset()),
    };
    const run = act[e.key];
    if (!run || e.target !== e.currentTarget) return;
    e.preventDefault();
    run();
  };

  const show3d = view === '3d' && can3d && !failed;
  const Escena = show3d && map ? Stage : null;
  const vistaPrevia = telefono && !amplia;
  const seatView = Boolean(Escena && pickedZone && fromZone);

  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-h`}>
      <dialog
        ref={cajaRef}
        open
        aria-labelledby={`${id}-h`}
        className={styles.caja}
        onClose={() => {
          cajaRef.current?.setAttribute('open', '');
          setAmplia(false);
          setFromZone(enTelefono());
        }}
      >
            <div
              ref={boxRef}
              className={styles.stageBox}
              onClickCapture={(e) => {
                // En el plano cada zona es una liga (sin JavaScript compra directo); aquí un toque la elige.
                const href = (e.target as Element).closest?.('a')?.getAttribute('href');
                const z = href ? zones.find((x) => x.href === href) : null;
                if (!z || e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                elegir(z.zone);
              }}
            >
              {/* Mientras baja la escena se ve el plano, que ya sirve para elegir. */}
              {map && !Escena ? (
                <ZonePlan
                  map={map}
                  zones={zones}
                  activeZone={active ?? pickedZone?.zone ?? null}
                  onHoverZone={setActive}
                  className={show3d ? `${styles.plan} ${styles.planEspera}` : styles.plan}
                />
              ) : null}
              {Escena && map ? (
                <div
                  className={styles.scene}
                  data-sentado={seatView || undefined}
                  // Tarjeta del teléfono: es una vista previa (imagen); se maneja a pantalla completa.
                  tabIndex={vistaPrevia ? undefined : 0}
                  role={vistaPrevia ? 'img' : 'application'}
                  aria-label={vistaPrevia ? `Vista del escenario desde ${pickedZone?.name ?? 'tu lugar'}` : 'Recinto en 3D. Flechas izquierda y derecha giran, más y menos acercan y alejan, cero regresa a la vista inicial. Las zonas y sus precios están en la lista de al lado.'}
                  onKeyDown={onSceneKey}
                >
                  <Escena
                    map={map}
                    zones={zones}
                    accent={accent}
                    sign={sign}
                    cartel={poster}
                    className={styles.sceneInner}
                    onPickZone={(z) => elegir(z.zone)}
                    viewFrom={seatView ? pickedZone!.zone : null}
                    cameraRef={cameraRef}
                    onUserInteract={() => setMoved(true)}
                  />
                </div>
              ) : null}
              {Escena && !seatView ? (
                <div className={styles.controls} role="toolbar" aria-label="Mover la vista del recinto">
                  <button type="button" aria-label="Girar a la izquierda" title="Girar a la izquierda" onClick={() => cam((c) => c.rotate(-STEP))}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M9 5 4 10l5 5" />
                      <path d="M4 10h9a7 7 0 0 1 7 7v1" />
                    </svg>
                  </button>
                  <button type="button" aria-label="Girar a la derecha" title="Girar a la derecha" onClick={() => cam((c) => c.rotate(STEP))}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="m15 5 5 5-5 5" />
                      <path d="M20 10h-9a7 7 0 0 0-7 7v1" />
                    </svg>
                  </button>
                  <span className={styles.controlsGap} aria-hidden="true" />
                  <button type="button" aria-label="Acercar" title="Acercar" onClick={() => cam((c) => c.zoom(0.82))}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                  <button type="button" aria-label="Alejar" title="Alejar" onClick={() => cam((c) => c.zoom(1.22))}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12h14" />
                    </svg>
                  </button>
                </div>
              ) : null}
              {seatView ? (
                <p className={styles.seatBadge} role="status">
                  Así se ve desde {pickedZone!.name}
                </p>
              ) : null}
              {Escena && moved && !seatView ? (
                <button
                  type="button"
                  className={styles.home}
                  onClick={() => {
                    cam((c) => c.reset());
                    setMoved(false);
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 12a8 8 0 1 0 2.6-5.9" />
                    <path d="M4 4v5h5" />
                  </svg>
                  Vista inicial
                </button>
              ) : null}
              {sinMapa ? (
                <p className={styles.loading} role="status">
                  No pudimos cargar el recinto. Puedes elegir tu zona en la lista.
                  <button type="button" onClick={() => setSinMapa(false)}>
                    Reintentar
                  </button>
                </p>
              ) : !map || (show3d && !Stage) ? (
                <p className={styles.loading} role="status">
                  {show3d ? 'Cargando el recinto en 3D…' : 'Cargando el plano…'}
                </p>
              ) : null}
            {can3d ? (
              <div className={styles.toggle} role="group" aria-label="Vista del recinto">
                <button type="button" aria-pressed={view === '3d'} onClick={() => setView('3d')}>
                  3D
                </button>
                <button type="button" aria-pressed={view === 'plano'} onClick={() => setView('plano')}>
                  Plano
                </button>
              </div>
            ) : null}
            {/* Teléfono con señal lenta (o «menos movimiento»): abre en plano y el 3D se pide aquí. */}
            {amplia && telefono && can3d && !failed && view === 'plano' ? (
              <button type="button" className={styles.pedir3d} onClick={() => setView('3d')}>
                Ver en 3D
              </button>
            ) : null}
            {!amplia && Escena ? (
              // Teléfono: la tarjeta es un solo botón; así el dedo que baja la página no se atora en la escena.
              // Con el plano no hace falta: ahí cada zona ya se toca, y el botón las tapaba.
              <button type="button" className={styles.abrirTarjeta} onClick={() => elegir(pickedZone?.zone ?? ordered[0].zone)}>
                <span>Siéntate y mira</span>
              </button>
            ) : null}
            </div>
            <button type="button" className={styles.cerrar} onClick={() => cajaRef.current?.close()}>
              Cerrar
            </button>

        <div className={styles.lado}>
          <div className={styles.panel}>
            <h2 id={`${id}-h`} className={styles.title}>
              {title}
            </h2>
            <p className={styles.intro}>{intro}</p>
            <ul className={styles.list} aria-label="Zonas y precios" data-muchas={ordered.length > 4 ? '' : undefined}>
              {ordered.map((z) => (
                <li key={z.zone}>
                  <button
                    type="button"
                    className={styles.zoneRow}
                    disabled={z.soldOut}
                    aria-pressed={!z.soldOut && pickedZone?.zone === z.zone}
                    onClick={() => elegir(z.zone)}
                    onMouseEnter={() => setActive(z.zone)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(z.zone)}
                    onBlur={() => setActive(null)}
                  >
                    <span className={styles.swatch} style={{ background: z.color }} aria-hidden="true" />
                    <span className={styles.zoneText}>
                      <strong>{z.name}</strong>
                      <small>
                        {detalleDe(z)}
                        {!z.soldOut && z.remaining != null && z.remaining <= 50 ? ` · Quedan ${z.remaining}` : ''}
                      </small>
                    </span>
                    <span className={styles.price}>{z.soldOut ? 'Agotado' : money(z.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {pickedZone ? (
              <div className={styles.pie}>
                <div className={styles.cuantos} role="group" aria-label="Cuántos boletos">
                  <button type="button" aria-label="Quitar un boleto" disabled={cuantos <= 1} onClick={() => setQty(cuantos - 1)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12h14" />
                    </svg>
                  </button>
                  <output aria-live="polite">{cuantos}</output>
                  <button type="button" aria-label="Agregar un boleto" disabled={cuantos >= tope} onClick={() => setQty(cuantos + 1)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                </div>
                <a
                  className={styles.pickGo}
                  href={cuantos > 1 ? `${pickedZone.href}&cantidad=${cuantos}` : pickedZone.href}
                  aria-busy={going || undefined}
                  onClick={(e) => {
                    // Un doble toque no abre dos veces la compra.
                    if (going) {
                      e.preventDefault();
                      return;
                    }
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    setGoing(true);
                    router.push(e.currentTarget.getAttribute('href')!);
                  }}
                >
                  {going ? 'Abriendo…' : `Comprar ${money(pickedZone.price * cuantos)}`}
                </a>
              </div>
            ) : null}
            {/* Desde antes de que llegue la escena, apagado: si apareciera después, empujaría la lista. */}
            {pickedZone && show3d ? (
              <button type="button" className={styles.pickBack} disabled={!Escena} onClick={() => setFromZone((v) => !v)}>
                {fromZone ? 'Ver todo el recinto' : `Ver desde ${pickedZone.name}`}
              </button>
            ) : null}
          </div>
        </div>
      </dialog>
    </section>
  );
}
