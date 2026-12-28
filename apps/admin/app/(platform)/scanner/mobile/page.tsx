'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, StatusDot } from '@boletera/ui';
import { CameraScanner } from '../CameraScanner';
import { RecentValidations } from '../RecentValidations';
import { ScanFeedback, type FeedbackState } from '../ScanFeedback';
import { ScannerAccessGate } from '../ScannerAccessGate';
import { readHighVisibility, writeHighVisibility } from '../scan-store';
import { useScanStation } from '../useScanStation';
import type { ScanSource } from '../types';
import styles from '../scanner.module.scss';

const IDLE_FEEDBACK: FeedbackState = {
  verdict: 'idle',
  title: 'Listo',
  detail: 'Pasa el código por el lector',
};

/**
 * PDA / phone gate kiosk: no sidebar, huge ENTRY/EXIT, wedge-first input,
 * massive outdoor feedback, swipe recent list. Internal ops only.
 */
function MobileScannerInner() {
  const station = useScanStation();
  const [highVis, setHighVis] = useState(true);

  useEffect(() => {
    setHighVis(readHighVisibility() || true);
  }, []);

  const clearFeedback = station.clearFeedback;
  const lastResultId = station.lastResult?.id;
  const lastVerdict = station.lastResult?.verdict;

  useEffect(() => {
    if (!lastResultId) return;
    const loud =
      lastVerdict === 'rejected' && station.lastResult?.denyKind === 'already_inside';
    const timer = window.setTimeout(() => clearFeedback(), loud ? 10_000 : 5_000);
    return () => window.clearTimeout(timer);
  }, [clearFeedback, lastResultId, lastVerdict, station.lastResult?.denyKind]);

  const scanFn = station.scan;
  const onScan = useCallback(
    (raw: string, source: ScanSource) => {
      void scanFn(raw, source);
    },
    [scanFn],
  );

  const feedback: FeedbackState = station.lastResult
    ? {
        verdict: station.lastResult.verdict,
        title: station.lastResult.title,
        detail: station.lastResult.detail,
        code: station.log[0]?.ticket?.code,
        direction: station.lastResult.direction,
        presence: station.lastResult.presence,
        denyKind: station.lastResult.denyKind,
        latencyMs: station.lastResult.latencyMs,
      }
    : IDLE_FEEDBACK;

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
        ? 'Conexión inestable'
        : 'En línea';

  return (
    <div
      className={`${styles.page} ${styles.mobilePage} ${highVis ? styles.highVis : ''}`}
    >
      <header className={styles.mobileTop}>
        <div className={styles.mobileTopMeta}>
          <StatusDot
            tone={connectivityTone}
            pulse={station.connectivity === 'online'}
            label={connectivityLabel}
          />
          <span className={styles.mobileStation}>{station.station || 'Puerta'}</span>
        </div>
        <div className={styles.mobileTopActions}>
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
            {station.soundEnabled ? 'Sonido activado' : 'Sonido apagado'}
          </Button>
          <Link href="/scanner" className={styles.mobileExitLink}>
            Panel
          </Link>
        </div>
      </header>

      <div className={styles.modeToggle} role="group" aria-label="Modo de acceso">
        <button
          type="button"
          className={`${styles.modeBtn} ${styles.modeBtnEntry} ${
            station.direction === 'ENTRY' ? styles.modeBtnActive : ''
          } ${styles.modeBtnTouch}`}
          aria-pressed={station.direction === 'ENTRY'}
          onClick={() => station.setDirection('ENTRY')}
        >
          <span className={styles.modeBtnLabel}>ENTRADA</span>
        </button>
        <button
          type="button"
          className={`${styles.modeBtn} ${styles.modeBtnExit} ${
            station.direction === 'EXIT' ? styles.modeBtnActive : ''
          } ${styles.modeBtnTouch}`}
          aria-pressed={station.direction === 'EXIT'}
          onClick={() => station.setDirection('EXIT')}
        >
          <span className={styles.modeBtnLabel}>SALIDA</span>
        </button>
      </div>

      <button
        type="button"
        className={styles.flipBtn}
        onClick={() =>
          station.setDirection(station.direction === 'ENTRY' ? 'EXIT' : 'ENTRY')
        }
      >
        Cambiar a {station.direction === 'ENTRY' ? 'salida' : 'entrada'}
      </button>

      <ScanFeedback feedback={feedback} />

      <CameraScanner
        onScan={onScan}
        disabled={station.queueing}
        direction={station.direction}
        wedgeFirst
      />

      <RecentValidations
        records={station.log}
        onClear={station.clearLog}
        limit={16}
        swipeable
      />

      {station.queue.length > 0 ? (
        <p className={styles.degradeBanner} role="status">
          {station.queue.length} sin confirmar
          {station.online ? (
            <>
              {' · '}
              <button
                type="button"
                className={styles.inlineSync}
                onClick={() => void station.flushQueue()}
              >
                Enviar ahora
              </button>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

export default function MobileScannerPage() {
  return (
    <ScannerAccessGate>
      <MobileScannerInner />
    </ScannerAccessGate>
  );
}
