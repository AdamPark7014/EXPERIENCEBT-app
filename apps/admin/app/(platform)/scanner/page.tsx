'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  PageHeader,
  SegmentedControl,
  StatusDot,
} from '@boletera/ui';
import type { MetricsAlert } from '@boletera/shared';
import {
  useAccessMetrics,
  useEventAccessZones,
  useMetricsAlerts,
  useMetricsTimeseries,
} from '@/lib/queries';
import { useGateEvents } from '@/lib/queries/events';
import { consoleEventLabel, defaultConsoleEventId } from '@/lib/console-event';
import { isGateOnlyRole } from '@/lib/access-ops';
import { useSession } from '@/lib/use-session';
import { AccessPointsPanel } from './AccessPointsPanel';
import { ArrivalCurve } from './ArrivalCurve';
import { CameraScanner } from './CameraScanner';
import { IncidentsPanel } from './IncidentsPanel';
import { LiveKpis } from './LiveKpis';
import { RecentValidations } from './RecentValidations';
import { ScanFeedback, type FeedbackState } from './ScanFeedback';
import { formatRelative } from './format';
import { RANGE_OPTIONS, buildScannerRange } from './range';
import { readHighVisibility, writeHighVisibility } from './scan-store';
import { KeepAwake } from '@/components/KeepAwake';
import { useScanStation } from './useScanStation';
import type { Incident, RangeKey, ScanSource } from './types';
import styles from './scanner.module.scss';

const IDLE_FEEDBACK: FeedbackState = {
  verdict: 'idle',
  title: 'Listo para validar',
  detail: 'El resultado aparece aquí al instante',
};

const METRICS_POLL_MS = 30_000;

function alertToIncident(alert: MetricsAlert): Incident {
  return {
    id: `platform-${alert.id}`,
    tone: alert.severity,
    title: alert.title,
    detail: alert.explanation || alert.suggestedAction,
    at: alert.detectedAt,
    origin: 'platform',
  };
}

export default function ScannerPage() {
  const { organizationId, status, can, role } = useSession();
  // Aforo, llegadas e incidentes son de quien coordina; en la puerta solo se escanea.
  const seesOps = !isGateOnlyRole(role);
  const router = useRouter();
  const [rangeKey, setRangeKey] = useState<RangeKey>('today');
  const [eventId, setEventId] = useState('');
  const [highVis, setHighVis] = useState(false);
  const [showOps, setShowOps] = useState(false);
  // Teléfono: estación, evento y zona se eligen una vez; plegados dejan el resultado y la lectura a la vista.
  const [stationOpen, setStationOpen] = useState(false);
  const station = useScanStation();
  const canScan = can('ticket:scan');

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (canScan) return;
    router.replace('/access/reports');
  }, [canScan, router, status]);

  const events = useGateEvents();
  // La puerta lee para un evento: por omisión el que está pasando o el próximo. Con «Todos» no había zona y un
  // boleto bueno salía rechazado (28-12-2026).
  const isConsole = !organizationId;
  const selectedEventId = eventId || defaultConsoleEventId(events.data);
  const range = useMemo(() => buildScannerRange(rangeKey), [rangeKey]);
  const metricsParams = useMemo(
    () => ({
      from: range.from,
      to: range.to,
      organizationId: organizationId ?? undefined,
      eventId: selectedEventId || undefined,
    }),
    [selectedEventId, organizationId, range.from, range.to],
  );

  // Sin cliente en la sesión, las métricas esperan a saber de qué evento son.
  const scoped = seesOps && Boolean(organizationId || metricsParams.eventId);
  const access = useAccessMetrics(metricsParams, { enabled: scoped });
  const timeseries = useMetricsTimeseries(
    {
      ...metricsParams,
      granularity: range.granularity,
      metric: 'checkins',
    },
    { enabled: scoped },
  );
  const alerts = useMetricsAlerts(metricsParams);
  const eventZones = useEventAccessZones(selectedEventId);

  useEffect(() => {
    setHighVis(readHighVisibility());
  }, []);

  const zones = eventZones.data?.zones ?? [];
  const selectedEvent = events.data?.find((event) => event.id === selectedEventId);
  const selectedZone = zones.find((zone) => zone.id === station.zoneId) ?? null;

  useEffect(() => {
    if (!selectedEventId || !eventZones.data) return;
    if (!zones.length) {
      // Sin zonas en este recinto: la guardada de otro evento haría rechazar boletos buenos.
      if (station.zoneId) station.setZoneId('');
      return;
    }
    if (station.zoneId && zones.some((zone) => zone.id === station.zoneId)) return;
    station.setZoneId(zones[0]!.id);
    // Only re-bind when the event's zone catalog changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- station setters are stable; zoneId read intentionally omitted
  }, [selectedEventId, eventZones.data]);

  const gateOptions = selectedZone?.gateLabels ?? [];

  useEffect(() => {
    if (!gateOptions.length) return;
    if (gateOptions.includes(station.station)) return;
    station.setStation(gateOptions[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedZone?.id, gateOptions.join('|')]);

  const refetchAccess = access.refetch;
  const refetchTimeseries = timeseries.refetch;
  const refetchAlerts = alerts.refetch;
  const clearFeedback = station.clearFeedback;
  const lastResultId = station.lastResult?.id;
  const lastVerdict = station.lastResult?.verdict;

  useEffect(() => {
    if (!seesOps) return;
    const id = window.setInterval(() => {
      void refetchAccess();
      void refetchTimeseries();
      void refetchAlerts();
    }, METRICS_POLL_MS);
    return () => window.clearInterval(id);
  }, [refetchAccess, refetchAlerts, refetchTimeseries, seesOps]);

  useEffect(() => {
    if (!lastResultId) return;
    if (lastVerdict === 'approved' && seesOps) {
      void refetchAccess();
      void refetchTimeseries();
    }
    const loud =
      lastVerdict === 'rejected' && station.lastResult?.denyKind === 'already_inside';
    const timer = window.setTimeout(() => clearFeedback(), loud ? 10_000 : 6_000);
    return () => window.clearTimeout(timer);
  }, [
    clearFeedback,
    lastResultId,
    lastVerdict,
    refetchAccess,
    refetchTimeseries,
    station.lastResult?.denyKind,
    seesOps,
  ]);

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

  const arrivalPoints = useMemo(() => {
    const fromTs = timeseries.data?.series?.[0]?.points;
    if (fromTs?.length) return fromTs;
    return access.data?.checkInByHour?.points ?? [];
  }, [access.data?.checkInByHour?.points, timeseries.data?.series]);

  const doorRows = access.data?.trafficByAccessPoint?.rows ?? [];
  const doorTotal = access.data?.trafficByAccessPoint?.total ?? 0;

  const platformError =
    access.error instanceof Error
      ? access.error.message
      : timeseries.error instanceof Error
        ? timeseries.error.message
        : null;

  const incidents = useMemo(() => {
    const local: Incident[] = station.log
      .filter((r) => r.verdict === 'rejected')
      .slice(0, 12)
      .map((r) => ({
        id: `station-${r.id}`,
        tone: 'warning' as const,
        title: 'Escaneo rechazado',
        detail: r.reason ?? r.ticket?.eventTitle ?? r.raw.slice(0, 48),
        at: r.at,
        origin: 'station' as const,
      }));

    const platform = (alerts.data?.alerts ?? [])
      .filter((a) => a.domain === 'access' || a.severity === 'critical')
      .slice(0, 8)
      .map(alertToIncident);

    return [...local, ...platform]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 16);
  }, [alerts.data?.alerts, station.log]);

  const generatedAt =
    access.data?.generatedAt ?? timeseries.data?.generatedAt ?? alerts.data?.generatedAt ?? null;
  const metricsLoading = access.isPending || timeseries.isPending;
  const metricsDegraded = Boolean(platformError) && !access.data;
  const queued = station.queue.length;

  const connectivityTone =
    station.connectivity === 'online'
      ? 'success'
      : station.connectivity === 'degraded'
        ? 'warning'
        : 'danger';

  const connectivityLabel =
    station.connectivity === 'offline'
      ? 'Sin red, se guarda aquí'
      : station.connectivity === 'degraded'
        ? 'Conexión inestable, se reintenta'
        : 'En línea';

  if (status === 'authenticated' && !canScan) {
    return null;
  }

  const offline = station.connectivity === 'offline';

  return (
    <div className={`${styles.page} ${highVis ? styles.highVis : ''}`}>
      <KeepAwake />
      <PageHeader bordered={false}
        title="Escáner de accesos"
        description="Lee el boleto y deja pasar o detén a la persona."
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
              Contraste alto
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
            {queued > 0 && station.online ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void station.flushQueue()}
              >
                Enviar pendientes ({queued})
              </Button>
            ) : null}
          </div>
        }
      >
        <div className={styles.toolbar}>
          <div className={styles.statusCluster} role="status">
            <StatusDot
              tone={connectivityTone}
              pulse={station.connectivity === 'online'}
              label={connectivityLabel}
            />
            {queued > 0 ? (
              <Badge tone="neutral" variant="soft" size="sm">
                {queued} {queued === 1 ? 'pendiente' : 'pendientes'}
              </Badge>
            ) : null}
            {metricsDegraded ? (
              <Badge tone="danger" variant="soft" size="sm">
                Cifras sin actualizar
              </Badge>
            ) : null}
            {generatedAt ? (
              <Badge tone="neutral" variant="outline" size="sm" dot>
                Actualizado {formatRelative(generatedAt)}
              </Badge>
            ) : null}
          </div>
          <button
            type="button"
            className={styles.stationSummary}
            aria-expanded={stationOpen}
            aria-controls="estacion"
            onClick={() => setStationOpen((open) => !open)}
          >
            <span>
              <b>{station.station || 'Sin estación'}</b>
              <small>
                {selectedEvent ? consoleEventLabel(selectedEvent, isConsole) : events.isPending ? 'Cargando eventos…' : 'Sin eventos'}
                {selectedZone ? ` · ${selectedZone.name}` : ''}
              </small>
            </span>
            <em>{stationOpen ? 'Listo' : 'Cambiar'}</em>
          </button>
          <div id="estacion" className={styles.filterRow} data-open={stationOpen || undefined}>
            <label className={styles.stationField}>
              <span>Estación</span>
              {gateOptions.length > 0 ? (
                <select
                  value={gateOptions.includes(station.station) ? station.station : gateOptions[0]}
                  onChange={(e) => station.setStation(e.target.value)}
                >
                  {gateOptions.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={station.station}
                  onChange={(e) => station.setStation(e.target.value)}
                  placeholder="Puerta A"
                  autoComplete="off"
                />
              )}
            </label>
            <label className={styles.stationField}>
              <span>Evento</span>
              <select
                value={selectedEventId}
                onChange={(e) => setEventId(e.target.value)}
                disabled={events.isPending}
              >
                {selectedEventId ? null : (
                  <option value="">{events.isPending ? 'Cargando eventos…' : 'Sin eventos'}</option>
                )}
                {(events.data ?? []).map((event) => (
                  <option key={event.id} value={event.id}>
                    {consoleEventLabel(event, isConsole)}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.stationField}>
              <span>Zona</span>
              <select
                value={station.zoneId}
                onChange={(e) => station.setZoneId(e.target.value)}
                disabled={!selectedEventId || eventZones.isPending || zones.length === 0}
              >
                {!selectedEventId ? (
                  <option value="">Elige un evento</option>
                ) : zones.length === 0 ? (
                  <option value="">Sin zonas</option>
                ) : (
                  zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                      {zone.capacity != null ? ` · cupo ${zone.capacity.toLocaleString('es-MX')}` : ''}
                    </option>
                  ))
                )}
              </select>
            </label>
            {showOps ? (
              <SegmentedControl
                label="Rango de métricas"
                size="sm"
                value={rangeKey}
                onValueChange={setRangeKey}
                options={RANGE_OPTIONS}
              />
            ) : null}
          </div>
          {selectedEventId && !eventZones.isPending && zones.length === 0 ? (
            <p className={styles.degradeBanner} role="status">
              Este recinto no tiene zonas: se valida en una sola puerta.{' '}
              {seesOps ? <Link href="/access-zones">Configurar zonas</Link> : null}
            </p>
          ) : null}
        </div>
      </PageHeader>

      {offline ? (
        <p className={styles.offlineBanner} role="alert">
          Sin conexión a internet
          <span className={styles.offlineBannerDetail}>
            Los códigos se guardan aquí y se envían al volver la red. Hasta entonces no hay
            confirmación de acceso.
          </span>
        </p>
      ) : null}
      {station.connectivity === 'degraded' && !offline ? (
        <p className={styles.degradeBanner} role="status">
          La conexión falla: este escaneo puede quedar pendiente. No dejes pasar hasta ver «Pasa».
          Se reintenta solo{queued > 0 ? ` · ${queued} ${queued === 1 ? 'pendiente' : 'pendientes'}` : ''}.
        </p>
      ) : null}
      {platformError && !metricsDegraded && !offline ? (
        <p className={styles.degradeBanner} role="status">
          No se pudieron actualizar algunas cifras. Puedes seguir validando.
        </p>
      ) : null}
      {metricsDegraded && !offline ? (
        <p className={styles.degradeBanner} role="alert">
          No se pudieron cargar las cifras del evento. Puedes seguir validando; abajo solo están las
          lecturas de este navegador.
        </p>
      ) : null}

      {showOps ? (
        <>
          <LiveKpis
            stats={{ ...station.stats, queued }}
            ticketsCheckedIn={access.data?.ticketsCheckedIn ?? null}
            ticketsNoShow={access.data?.ticketsNoShow ?? null}
            noShowRate={access.data?.noShowRate ?? null}
            loading={metricsLoading}
            degraded={metricsDegraded}
          />
        </>
      ) : null}

      <div className={styles.layout}>
        <section className={styles.captureCol} aria-label="Lectura del boleto">
          <div className={styles.modeToggle} role="group" aria-label="Modo de acceso">
            {(
              [
                ['ENTRY', 'Entrada', 'Deja pasar a quien llega', styles.modeBtnEntry],
                ['EXIT', 'Salida', 'Permite volver a entrar', styles.modeBtnExit],
              ] as const
            ).map(([direction, label, hint, tone]) => (
              <button
                key={direction}
                type="button"
                className={`${styles.modeBtn} ${tone} ${station.direction === direction ? styles.modeBtnActive : ''}`}
                aria-pressed={station.direction === direction}
                onClick={() => station.setDirection(direction)}
              >
                <span className={styles.modeBtnLabel}>{label}</span>
                <span className={styles.modeBtnHint}>{hint}</span>
              </button>
            ))}
          </div>
          <CameraScanner onScan={onScan} disabled={station.queueing} direction={station.direction} />
        </section>

        <section className={styles.resultCol} aria-label="Resultado">
          <ScanFeedback feedback={feedback} />
          <div className={styles.history}>
            <RecentValidations records={station.log} onClear={station.clearLog} />
            {queued > 0 ? (
              <Card variant="outline" padding="md">
                <CardHeader as="h2"
                  title="Cola sin confirmar"
                  description={
                    offline
                      ? `${queued} pendientes sin red: todavía no son accesos confirmados`
                      : `${queued} pendientes de sincronizar con el servidor`
                  }
                  actions={
                    station.online ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void station.flushQueue()}
                      >
                        Sincronizar
                      </Button>
                    ) : null
                  }
                />
                <ul className={styles.queueList}>
                  {station.queue.slice(0, 8).map((item) => (
                    <li key={item.id}>
                      <code>{item.raw.slice(0, 48)}</code>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>
        </section>
      </div>

      {seesOps ? (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setShowOps((v) => !v)} aria-expanded={showOps}>
            {showOps ? 'Ocultar cifras' : 'Ver cifras de la puerta'}
          </Button>
        </div>
      ) : null}
      {showOps ? (
        <section className={styles.opsCol} aria-label="Operación y métricas">
          <ArrivalCurve
            points={arrivalPoints}
            granularity={range.granularity === 'day' ? 'day' : 'hour'}
            loading={metricsLoading}
            errorMessage={
              timeseries.error instanceof Error && !arrivalPoints.length
                ? timeseries.error.message
                : undefined
            }
          />
          <AccessPointsPanel
            rows={doorRows}
            total={doorTotal}
            loading={access.isPending}
            available={doorRows.length > 0}
          />
          <IncidentsPanel incidents={incidents} loading={alerts.isPending} />
        </section>
      ) : null}

      <p className={styles.privacyNote}>
        La cámara no guarda imágenes. El historial y los pendientes sin conexión se quedan en este navegador.
      </p>
    </div>
  );
}
