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
import type { EventZoneStageProps } from '@boletera/venue-stage';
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
  /** Ruta de compra (por omisión `/boletos`, que lee `?zona=`). */
  basePath?: string;
}

const KIND: Record<SaleZone['kind'], string> = {
  seated: 'Butaca numerada',
  standing: 'De pie',
  tables: 'Mesa',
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
  intro = 'Toca una zona del recinto para ver sus boletos.',
  accent,
  sign,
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

  if (mode !== 'map' || !map || !zones.length) return null;

  const show3d = view === '3d' && can3d && !failed;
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
                activeZone={active}
                onHoverZone={setActive}
                className={show3d && Stage ? styles.hidden : styles.plan}
              />
              {show3d && Stage ? (
                <div className={styles.scene}>
                  <Stage
                    map={map}
                    zones={zones}
                    accent={accent}
                    sign={sign}
                    className={styles.sceneInner}
                    onPickZone={(z) => router.push(z.href)}
                  />
                </div>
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
            {show3d && Stage ? (
              <p className={styles.hint}>Arrastra para girar el recinto y toca una zona para comprar.</p>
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
                      data-active={active === z.zone || undefined}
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
