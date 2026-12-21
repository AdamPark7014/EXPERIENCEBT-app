'use client';

import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { readSeatMap, saleZonesFromMap } from '@boletera/shared';
import type { EventZoneStageProps } from '@boletera/venue-stage';
import { ZonePlan } from '../seatmap/ZonePlan';
import type { SeatMapSectionEvent } from './SeatMapSection';
import styles from './ZoneViewSheet.module.scss';

export interface ZoneViewSheetProps {
  event: SeatMapSectionEvent;
  /** `Offer.zone` de la zona que se quiere ver. */
  zone: string;
  accent?: string | null;
  sign?: string | null;
  poster?: string | null;
  onClose: () => void;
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
 * «Así se ve desde tu zona»: hoja a pantalla completa (en el teléfono) con la cámara sentada a media
 * zona, mirando el escenario. Sin 3D, el plano con la zona marcada. Esc o «Cerrar» la quitan.
 */
export function ZoneViewSheet({ event, zone, accent, sign, poster, onClose }: ZoneViewSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const map = useMemo(() => readSeatMap(event.seatMap?.snapshotData), [event.seatMap]);
  const zones = useMemo(() => (map ? saleZonesFromMap(map, event.offers ?? []) : []), [map, event.offers]);
  const target = zones.find((z) => z.zone === zone) ?? null;
  const [Stage, setStage] = useState<ComponentType<EventZoneStageProps> | null>(null);
  const [can3d, setCan3d] = useState<boolean | null>(null);
  const [fromZone, setFromZone] = useState(true);

  useEffect(() => {
    dialog.current?.showModal();
    const ok = canWebGL();
    setCan3d(ok);
    if (!ok) return;
    let alive = true;
    import('@boletera/venue-stage')
      .then((m) => alive && setStage(() => m.EventZoneStage))
      .catch(() => alive && setCan3d(false));
    return () => {
      alive = false;
    };
  }, []);

  if (!map || !target) return null;

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby="vista-zona-h"
      onClose={onClose}
      onClick={(e) => {
        // Tocar fuera de la hoja la cierra (en escritorio, el fondo oscuro).
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
    >
      <div className={styles.panel}>
        <header className={styles.head}>
          <span className={styles.swatch} style={{ background: target.color }} aria-hidden="true" />
          <div>
            <p className={styles.eyebrow}>{fromZone ? 'Así se ve desde' : 'El recinto completo'}</p>
            <h2 id="vista-zona-h">{target.name}</h2>
          </div>
          <button type="button" className={styles.close} onClick={() => dialog.current?.close()}>
            Cerrar
          </button>
        </header>

        <div className={styles.stage}>
          {can3d && Stage ? (
            <Stage
              map={map}
              zones={zones}
              accent={accent}
              sign={sign}
              cartel={poster}
              className={styles.stageInner}
              viewFrom={fromZone ? target.zone : null}
            />
          ) : can3d === false ? (
            <ZonePlan map={map} zones={zones} activeZone={target.zone} className={styles.plan} />
          ) : (
            <p className={styles.loading} role="status">
              Preparando la vista…
            </p>
          )}
        </div>

        {can3d && Stage ? (
          <footer className={styles.foot}>
            <p>
              {fromZone
                ? 'Vista aproximada desde el centro de la zona. Cada boleto tiene su lugar dentro de ella.'
                : 'Arrastra para girar y pellizca para acercar.'}
            </p>
            <button type="button" className={styles.toggle} onClick={() => setFromZone((v) => !v)}>
              {fromZone ? 'Ver el recinto completo' : 'Volver a mi zona'}
            </button>
          </footer>
        ) : null}
      </div>
    </dialog>
  );
}
