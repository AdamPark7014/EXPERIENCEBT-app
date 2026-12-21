'use client';

import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useRouter } from 'next/navigation';
import {
  eventSaleMode,
  readSeatMap,
  saleZonesFromMap,
  type SaleZone,
  type SaleZoneOffer,
} from '@boletera/shared';
import type { EventZoneStageProps, Venue3DCameraHandle } from '@boletera/venue-stage';
import { ZonePlan } from '../seatmap/ZonePlan';
import base from './AutoHome.module.scss';
import styles from './SeatMapSection.module.scss';

/** Lo que la sección lee del evento (`GET /discovery/events/:slug`). */
export interface SeatMapSectionEvent {
  metadata?: unknown;
  seatMap?: { snapshotData?: unknown } | null;
  offers?: SaleZoneOffer[] | null;
}

export interface SeatMapSectionProps {
  event: SeatMapSectionEvent;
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

/**
 * «Elige tu zona»: el recinto del evento en 3D (o en plano) y la lista de zonas con precio. Cada
 * zona lleva a la compra de su boleto. Si el evento vende solo por acceso general (la Feria) o no
 * tiene mapa, no dibuja nada.
 */
export function SeatMapSection({
  event,
  id = 'mapa',
  title = 'Elige tu zona',
  intro = 'Toca una zona para ver su precio; la compra empieza hasta que tú lo confirmas.',
  accent,
  sign,
  poster,
  basePath,
}: SeatMapSectionProps) {
  const router = useRouter();
  const map = useMemo(() => readSeatMap(event.seatMap?.snapshotData), [event.seatMap]);
  const zones = useMemo(
    () => (map ? saleZonesFromMap(map, event.offers ?? [], { basePath }) : []),
    [map, event.offers, basePath],
  );
  const mode = eventSaleMode({ metadata: event.metadata, seatMap: event.seatMap });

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
  const [fromZone, setFromZone] = useState(true);
  const [going, setGoing] = useState(false);

  // 3D solo si el navegador puede y la persona no pidió menos movimiento; si no, el plano.
  useEffect(() => {
    const ok = canWebGL();
    setCan3d(ok);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ok && !calm) setView('3d');
  }, []);

  // La escena pesa: se baja cuando la sección está por entrar a la pantalla.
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
      { rootMargin: '600px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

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

  // Esc suelta la zona elegida, igual que tocar «Cambiar».
  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicked(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked]);

  if (mode !== 'map' || !map || !zones.length) return null;

  const pickedZone = picked ? zones.find((z) => z.zone === picked && !z.soldOut) ?? null : null;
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
  const seatView = Boolean(show3d && Stage && pickedZone && fromZone);
  const ordered = [...zones].sort((a, b) => b.price - a.price);

  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-h`}>
      <div className={base.shell}>
        <header className={styles.head}>
          <p className={styles.eyebrow}>Mapa del recinto</p>
          <h2 id={`${id}-h`} className={styles.title}>
            {title}
          </h2>
          <p className={styles.intro}>{intro}</p>
        </header>

        <div className={styles.layout}>
          <div className={styles.stageCol}>
            <div ref={boxRef} className={styles.stageBox}>
              <ZonePlan
                map={map}
                zones={zones}
                activeZone={active ?? picked}
                onHoverZone={setActive}
                className={show3d && Stage ? styles.hidden : styles.plan}
              />
              {show3d && Stage ? (
                <div
                  className={styles.scene}
                  data-sentado={seatView || undefined}
                  tabIndex={0}
                  role="application"
                  aria-label="Recinto en 3D. Flechas izquierda y derecha giran, más y menos acercan y alejan, cero regresa a la vista inicial. Las zonas y sus precios están en la lista de al lado."
                  onKeyDown={onSceneKey}
                >
                  <Stage
                    map={map}
                    zones={zones}
                    accent={accent}
                    sign={sign}
                    cartel={poster}
                    className={styles.sceneInner}
                    onPickZone={(z) => {
                      setPicked(z.zone);
                      setFromZone(true);
                    }}
                    viewFrom={seatView ? pickedZone!.zone : null}
                    cameraRef={cameraRef}
                    onUserInteract={() => setMoved(true)}
                  />
                </div>
              ) : null}
              {show3d && Stage && !seatView ? (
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
              {show3d && Stage && moved && !seatView ? (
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
              {show3d && !Stage ? (
                <p className={styles.loading} role="status">
                  Cargando el recinto en 3D…
                </p>
              ) : null}
            </div>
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
            {pickedZone ? (
              <div className={styles.pick} role="status" aria-live="polite">
                <span className={styles.swatch} style={{ background: pickedZone.color }} aria-hidden="true" />
                <span className={styles.zoneText}>
                  <strong>{pickedZone.name}</strong>
                  <small>
                    {KIND[pickedZone.kind]} · {money(pickedZone.price)}
                    {pickedZone.remaining != null && pickedZone.remaining <= 50 ? ` · Quedan ${pickedZone.remaining}` : ''}
                  </small>
                </span>
                <span className={styles.pickActions}>
                  {show3d && Stage ? (
                    <button type="button" className={styles.pickBack} onClick={() => setFromZone((v) => !v)}>
                      {fromZone ? 'Ver la sala' : 'Ver desde aquí'}
                    </button>
                  ) : null}
                  <button type="button" className={styles.pickBack} onClick={() => setPicked(null)}>
                    Cambiar
                  </button>
                  <a
                    className={styles.pickGo}
                    href={pickedZone.href}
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
                      router.push(pickedZone.href);
                    }}
                  >
                    {going ? 'Abriendo…' : 'Comprar aquí'}
                  </a>
                </span>
              </div>
            ) : show3d && Stage ? (
              <p className={styles.hint}>Arrastra para girar y pellizca para acercar. Toca una zona para ver su precio.</p>
            ) : null}
          </div>

          <ul className={styles.list} aria-label="Zonas y precios">
            {ordered.map((z) => {
              const inner = (
                <>
                  <span className={styles.swatch} style={{ background: z.color }} aria-hidden="true" />
                  <span className={styles.zoneText}>
                    <strong>{z.name}</strong>
                    <small>
                      {KIND[z.kind]}
                      {z.soldOut
                        ? ' · Agotado'
                        : z.remaining != null && z.remaining <= 50
                          ? ` · Quedan ${z.remaining}`
                          : ''}
                    </small>
                  </span>
                  <span className={styles.price}>{z.soldOut ? 'Agotado' : money(z.price)}</span>
                </>
              );
              return (
                <li key={z.zone}>
                  {z.soldOut ? (
                    <div className={styles.zoneRow} data-soldout>
                      {inner}
                    </div>
                  ) : (
                    <a
                      className={styles.zoneRow}
                      href={z.href}
                      data-active={active === z.zone || picked === z.zone || undefined}
                      onMouseEnter={() => setActive(z.zone)}
                      onMouseLeave={() => setActive(null)}
                      onFocus={() => setActive(z.zone)}
                      onBlur={() => setActive(null)}
                    >
                      {inner}
                      <span className={styles.arrow} aria-hidden="true">
                        →
                      </span>
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
