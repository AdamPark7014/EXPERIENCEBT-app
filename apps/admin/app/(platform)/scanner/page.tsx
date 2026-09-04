'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  StatusDot,
} from '@boletera/ui';
import { useEventAccessZones } from '@/lib/queries';
import { useEvents } from '@/lib/queries/events';
import { CameraScanner } from './CameraScanner';
import { ScanFeedback, type FeedbackState } from './ScanFeedback';
import {
  readEventId,
  readHighVisibility,
  writeEventId,
  writeHighVisibility,
} from './scan-store';
import { useScanStation } from './useScanStation';
import type { ScanSource } from './types';
import styles from './scanner.module.scss';

const IDLE_FEEDBACK: FeedbackState = {
  verdict: 'idle',
  title: 'LISTO',
  detail: 'Escanea',
};

export default function ScannerPage() {
  const [eventId, setEventId] = useState('');
  const [highVis, setHighVis] = useState(false);
  const [pda, setPda] = useState(false);
  const station = useScanStation();

  const events = useEvents();
  const eventZones = useEventAccessZones(eventId);
  const zones = eventZones.data?.zones ?? [];

  useEffect(() => {
    setHighVis(readHighVisibility());
    const cached = readEventId();
    if (cached) setEventId(cached);
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches;
    setPda(reduce || coarse);
  }, []);

  useEffect(() => {
    if (!eventId) return;
    if (!zones.length) return;
    if (station.zoneId && zones.some((zone) => zone.id === station.zoneId)) return;
    station.setZoneId(zones[0]!.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bind once catalog loads
  }, [eventId, zones]);

  const clearFeedback = station.clearFeedback;
  const lastResultId = station.lastResult?.id;
  const lastVerdict = station.lastResult?.verdict;

  useEffect(() => {
    if (!lastResultId) return;
    const loud =
      lastVerdict === 'rejected' && station.lastResult?.denyKind === 'already_inside';
    const timer = window.setTimeout(() => clearFeedback(), loud ? 8_000 : 4_000);
    return () => window.clearTimeout(timer);
  }, [clearFeedback, lastResultId, lastVerdict, station.lastResult?.denyKind]);

  const scanFn = station.scan;
  const onScan = useCallback(
    (raw: string, source: ScanSource) => {
      void scanFn(raw, source);
    },
    [scanFn],
  );

  const onEventChange = (next: string) => {
    setEventId(next);
    writeEventId(next);
    if (!next) station.setZoneId('');
  };

  const feedback: FeedbackState = station.lastResult
    ? {
        verdict: station.lastResult.verdict,
        title: station.lastResult.title,
        detail: station.lastResult.detail,
        code: station.log[0]?.ticket?.code,
        direction: station.lastResult.direction,
        presence: station.lastResult.presence,
        denyKind: station.lastResult.denyKind,
      }
    : IDLE_FEEDBACK;

  const queued = station.queue.length;
  const offline = station.connectivity === 'offline';

  const connectivityTone =
    station.connectivity === 'online'
      ? 'success'
      : station.connectivity === 'degraded'
        ? 'warning'
        : 'danger';

  const connectivityLabel =
    station.connectivity === 'offline'
      ? 'Sin red'
      : station.connectivity === 'degraded'
        ? 'API lenta'
        : 'En línea';

  return (
    <div
      className={`${styles.page} ${styles.speedPage} ${highVis ? styles.highVis : ''} ${
        pda ? styles.pda : ''
      }`}
    >
      <PageHeader
        eyebrow="Puerta"
        title="Acceso"
        description="Dirección · escaneo · resultado"
        actions={
          <div className={styles.headerActions}>
            <Button
              type="button"
              variant={highVis ? 'primary' : 'outline'}
              size="sm"
              onClick={() => {
                setHighVis((prev) => {
                  const next = !prev;
                  writeHighVisibility(next);
                  return next;
                });
              }}
              aria-pressed={highVis}
            >
              Contraste
            </Button>
            <Button
              type="button"
              variant={station.soundEnabled ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => station.setSoundEnabled(!station.soundEnabled)}
              aria-pressed={station.soundEnabled}
            >
              {station.soundEnabled ? 'Sonido' : 'Mute'}
            </Button>
            {queued > 0 && station.online ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void station.flushQueue()}
              >
                Sync ({queued})
              </Button>
            ) : null}
          </div>
        }
      >
        <div className={styles.statusCluster} role="status">
          <StatusDot
            tone={connectivityTone}
            pulse={!pda && station.connectivity === 'online'}
            label={connectivityLabel}
          />
          {queued > 0 ? (
            <Badge tone="neutral" variant="soft" size="sm">
              {queued} cola
            </Badge>
          ) : null}
        </div>
      </PageHeader>

      {offline ? (
        <p className={styles.offlineBanner} role="alert">
          Sin red — cola local
        </p>
      ) : null}

      <section className={styles.speedStation} aria-label="Estación de acceso">
        <Card className={styles.scanCard} padding="md">
          <div className={styles.speedContext}>
            <label className={styles.stationField}>
              <span>Evento</span>
              <select
                value={eventId}
                onChange={(e) => onEventChange(e.target.value)}
                disabled={events.isPending}
              >
                <option value="">Todos</option>
                {(events.data ?? []).map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.title}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.stationField}>
              <span>Zona</span>
              <select
                value={station.zoneId}
                onChange={(e) => station.setZoneId(e.target.value)}
                disabled={!eventId || eventZones.isPending || zones.length === 0}
              >
                {!eventId ? (
                  <option value="">Elige evento</option>
                ) : eventZones.isPending ? (
                  <option value="">Cargando…</option>
                ) : zones.length === 0 ? (
                  <option value="">Sin zonas</option>
                ) : (
                  zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                    </option>
                  ))
                )}
              </select>
            </label>
            <label className={styles.stationField}>
              <span>Puerta</span>
              <input
                value={station.station}
                onChange={(e) => station.setStation(e.target.value)}
                placeholder="A"
                autoComplete="off"
              />
            </label>
          </div>

          <div className={styles.modeToggle} role="group" aria-label="Dirección">
            <button
              type="button"
              className={`${styles.modeBtn} ${styles.modeBtnEntry} ${
                station.direction === 'ENTRY' ? styles.modeBtnActive : ''
              }`}
              aria-pressed={station.direction === 'ENTRY'}
              onClick={() => station.setDirection('ENTRY')}
            >
              <span className={styles.modeBtnLabel}>DENTRO</span>
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${styles.modeBtnExit} ${
                station.direction === 'EXIT' ? styles.modeBtnActive : ''
              }`}
              aria-pressed={station.direction === 'EXIT'}
              onClick={() => station.setDirection('EXIT')}
            >
              <span className={styles.modeBtnLabel}>FUERA</span>
            </button>
          </div>

          <ScanFeedback feedback={feedback} compact />

          <CameraScanner
            onScan={onScan}
            disabled={station.queueing}
            direction={station.direction}
          />
        </Card>
      </section>
    </div>
  );
}
