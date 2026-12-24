'use client';

import { useMemo, useState } from 'react';
import { Badge, Button, EmptyState, Skeleton, StatusDot } from '@boletera/ui';
import type { AccessLiveScanRow } from '@boletera/shared';
import { useAccessLiveOps } from '@/lib/queries';
import { useActiveEvents } from '@/lib/queries/events';
import { consoleEventLabel, defaultConsoleEventId } from '@/lib/console-event';
import { useSession } from '@/lib/use-session';
import {
  errorMessage,
  formatCount,
  formatHourShort,
  formatPercentPoints,
  formatRelative,
} from '../dashboard/format';
import styles from './access.module.scss';

function formatLatencyMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

/** El motivo se guarda como código interno; en pantalla va en español. */
const DENY_REASONS: Record<string, string> = {
  'Already inside': 'Ya estaba dentro',
  'Not inside': 'No estaba dentro',
  'Ticket not found': 'Boleto no encontrado',
  'Invalid rotating signature': 'QR vencido o alterado',
};
const denyReason = (reason: string) => DENY_REASONS[reason] ?? reason;

function directionBadge(scan: AccessLiveScanRow): {
  label: string;
  className: string;
} {
  if (!scan.success) {
    return { label: 'Rechazo', className: `${styles.badge} ${styles.badgeDeny}` };
  }
  if (scan.direction === 'EXIT') {
    return { label: 'Salida', className: `${styles.badge} ${styles.badgeExit}` };
  }
  return { label: 'Entrada', className: `${styles.badge} ${styles.badgeEntry}` };
}

export default function AccessLivePage() {
  const { organizationId, role } = useSession();
  const [eventId, setEventId] = useState('');
  const events = useActiveEvents();
  const isPromoter = role?.toUpperCase() === 'PROMOTER';
  const showLatency = !isPromoter;

  // Consola de ExperienceBT (sin cliente): se mira un evento a la vez; por omisión el que está pasando,
  // el próximo o el más reciente, y el selector enseña cuál es.
  const isConsole = !organizationId;
  const effectiveEventId = eventId || (isConsole ? defaultConsoleEventId(events.data) : '');
  const params = useMemo(
    () => ({
      organizationId: organizationId ?? undefined,
      eventId: effectiveEventId || undefined,
    }),
    [effectiveEventId, organizationId],
  );

  const live = useAccessLiveOps(params, { enabled: Boolean(organizationId || effectiveEventId) });
  const data = live.data;
  const quiet = Boolean(
    data &&
      data.recentScans.length === 0 &&
      data.currentlyInside === 0 &&
      data.entriesToday === 0 &&
      data.exitsToday === 0 &&
      data.deniesToday === 0,
  );

  const eventOptions = useMemo(() => {
    const rows = events.data ?? [];
    return rows.map((ev) => ({ id: ev.id, title: consoleEventLabel(ev, isConsole) }));
  }, [events.data, isConsole]);

  const latencyHint = useMemo(() => {
    const lat = data?.latency;
    if (!lat) return 'Sin muestras aún';
    const parts: string[] = [];
    if (lat.sampleCountToday > 0) {
      parts.push(`${formatCount(lat.sampleCountToday)} hoy`);
    }
    if (lat.p95MsToday != null) {
      parts.push(`p95 ${formatLatencyMs(lat.p95MsToday)}`);
    }
    if (lat.sampleCountLastHour > 0) {
      parts.push(
        `${formatCount(lat.sampleCountLastHour)} / 1 h · media ${formatLatencyMs(lat.avgMsLastHour)}`,
      );
    }
    return parts.join(' · ') || 'Sin muestras aún';
  }, [data?.latency]);

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}>Operación · acceso</p>
          <h1 className={styles.title}>Acceso en vivo</h1>
          <p className={styles.subtitle}>
            Quién está dentro, el flujo del día por zona y los últimos escaneos de la puerta.
          </p>
        </div>
        <div className={styles.headerMeta}>
          <span className={styles.livePill}>
            <span className={styles.liveDot} aria-hidden />
            Actualización cada 15 s
          </span>
          {/* Siempre en su lugar (capataz ronda 8): al llegar la hora ya no salta el renglón ni los filtros. */}
          <span className={styles.stamp} aria-hidden={data?.generatedAt ? undefined : true}>
            {data?.generatedAt ? `${formatHourShort(data.generatedAt)} · ${formatRelative(data.generatedAt)}` : '—'}
          </span>
        </div>
      </header>

      <div className={styles.filters}>
        <label className={styles.srOnly} htmlFor="access-event-filter">
          Filtrar por evento
        </label>
        <select
          id="access-event-filter"
          className={styles.select}
          value={effectiveEventId}
          onChange={(e) => setEventId(e.target.value)}
          disabled={events.isPending}
        >
          {isConsole ? (
            events.isPending ? <option value="">Cargando eventos…</option> : null
          ) : (
            <option value="">Todos los eventos</option>
          )}
          {eventOptions.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.refreshBtn}
          disabled={live.isFetching}
          onClick={() => void live.refetch()}
        >
          {live.isFetching ? 'Actualizando…' : 'Actualizar ahora'}
        </button>
        {live.isError && data ? (
          <Badge tone="warning" size="sm" variant="soft">
            Última lectura en caché
          </Badge>
        ) : null}
      </div>

      {live.isPending && !data ? (
        <div className={styles.kpiGrid} aria-busy="true" role="status">
          {[0, 1, 2, 3, 4, ...(showLatency ? [5] : [])].map((i) => (
            <Skeleton key={i} height={96} radius={10} delay={i * 60} />
          ))}
          <span className={styles.srOnly}>Cargando métricas de acceso…</span>
        </div>
      ) : null}

      {live.isError && !data ? (
        <EmptyState
          headingLevel="h2"
          tone="danger"
          illustration="error"
          title="No se pudo cargar el acceso en vivo"
          description={errorMessage(
            live.error,
            'Revisa la sesión o reintenta en unos segundos.',
          )}
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => void live.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : null}

      {data && quiet ? (
        /* Capataz ronda 4: sin lecturas eran cinco ceros y dos avisos vacíos; ahora un solo estado claro. */
        <section className={styles.quiet} aria-label="Acceso sin lecturas hoy">
          <EmptyState
            illustration="inbox"
            headingLevel="h2"
            title="La puerta todavía no registra lecturas hoy"
            description="Al escanear el primer boleto verás aquí quién entra y cada lectura. Se actualiza cada 15 s."
          />
        </section>
      ) : null}

      {data && !quiet ? (
        <>
          <section className={styles.kpiGrid} aria-label="Indicadores de acceso hoy">
            <article className={`${styles.kpi} ${styles.kpiAccent}`}>
              <span className={styles.kpiLabel}>Dentro ahora</span>
              <strong className={styles.kpiValue}>{formatCount(data.currentlyInside)}</strong>
              <span className={styles.kpiHint}>Boletos ya escaneados</span>
            </article>
            <article className={`${styles.kpi} ${styles.kpiSuccess}`}>
              <span className={styles.kpiLabel}>Entradas hoy</span>
              <strong className={styles.kpiValue}>{formatCount(data.entriesToday)}</strong>
              <span className={styles.kpiHint}>Entradas admitidas</span>
            </article>
            <article className={styles.kpi}>
              <span className={styles.kpiLabel}>Salidas hoy</span>
              <strong className={styles.kpiValue}>{formatCount(data.exitsToday)}</strong>
              <span className={styles.kpiHint}>Salidas registradas</span>
            </article>
            <article className={styles.kpi}>
              <span className={styles.kpiLabel}>Reingresos hoy</span>
              <strong className={styles.kpiValue}>{formatCount(data.reEntriesToday)}</strong>
              <span className={styles.kpiHint}>Volvieron a entrar tras salir</span>
            </article>
            <article
              className={`${styles.kpi} ${data.denyRate >= 15 ? styles.kpiDanger : ''}`}
            >
              <span className={styles.kpiLabel}>Tasa de rechazo</span>
              <strong className={styles.kpiValue}>{formatPercentPoints(data.denyRate)}</strong>
              <span className={styles.kpiHint}>
                {formatCount(data.deniesToday)} denegados hoy
              </span>
            </article>
            {showLatency ? (
              <article className={styles.kpi}>
                <span className={styles.kpiLabel}>Latencia media</span>
                <strong className={styles.kpiValue}>
                  {formatLatencyMs(data.latency?.avgMsToday ?? data.latency?.avgMsLastHour)}
                </strong>
                <span className={styles.kpiHint}>{latencyHint}</span>
              </article>
            ) : null}
          </section>

          <div className={styles.grid}>
            <section className={styles.panel} aria-labelledby="zones-heading">
              <header className={styles.panelHead}>
                <div>
                  <h2 id="zones-heading" className={styles.panelTitle}>
                    Por zona
                  </h2>
                  <p className={styles.panelDesc}>
                    Dentro según su última entrada; flujo del día por punto
                  </p>
                </div>
                <StatusDot
                  tone={data.byZone.length > 0 ? 'success' : 'neutral'}
                  size="sm"
                  label={data.byZone.length > 0 ? 'Con datos' : 'Sin zonas'}
                />
              </header>
              <div className={styles.panelBody}>
                {data.byZone.length === 0 ? (
                  <div className={styles.emptyWrap}>
                    <EmptyState
                      size="sm"
                      illustration="inbox"
                      title="Sin movimiento por zona hoy"
                      description="Cuando haya escaneos con zona (o sin zona asignada), el desglose aparece aquí."
                    />
                  </div>
                ) : (
                  <div role="region" aria-label="Desglose por zona">
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th scope="col">Zona</th>
                          <th scope="col">Dentro</th>
                          <th scope="col">Ent.</th>
                          <th scope="col">Sal.</th>
                          <th scope="col">Reing.</th>
                          <th scope="col">Rech.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.byZone.map((zone) => (
                          <tr key={zone.zoneId ?? zone.zoneName}>
                            <td>{zone.zoneName}</td>
                            <td className={styles.num}>{formatCount(zone.currentlyInside)}</td>
                            <td className={styles.num}>{formatCount(zone.entries)}</td>
                            <td className={styles.num}>{formatCount(zone.exits)}</td>
                            <td className={styles.num}>{formatCount(zone.reEntries)}</td>
                            <td className={styles.num}>{formatCount(zone.denies)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            <section className={styles.panel} aria-labelledby="feed-heading">
              <header className={styles.panelHead}>
                <div>
                  <h2 id="feed-heading" className={styles.panelTitle}>
                    Últimos escaneos
                  </h2>
                  <p className={styles.panelDesc}>Últimas 24 h · máx. 40 lecturas</p>
                </div>
              </header>
              <div className={styles.panelBody}>
                {data.recentScans.length === 0 ? (
                  <div className={styles.emptyWrap}>
                    <EmptyState
                      size="sm"
                      illustration="inbox"
                      title="Todavía no hay escaneos"
                      description="El feed se llena en cuanto la puerta registre entradas, salidas o rechazos."
                    />
                  </div>
                ) : (
                  <ul className={styles.feed}>
                    {data.recentScans.map((scan) => {
                      const badge = directionBadge(scan);
                      return (
                        <li key={scan.id} className={styles.feedItem}>
                          <span className={badge.className}>{badge.label}</span>
                          <div className={styles.feedMain}>
                            <span className={styles.feedCode}>{scan.ticketCode}</span>
                            <span className={styles.feedMeta}>
                              {scan.zoneName ?? 'Sin zona'}
                              {' · '}
                              {scan.eventTitle}
                              {!scan.success && scan.reason
                                ? ` · ${denyReason(scan.reason)}`
                                : null}
                            </span>
                          </div>
                          <time
                            className={styles.feedTime}
                            dateTime={scan.scannedAt}
                            title={scan.scannedAt}
                          >
                            {formatHourShort(scan.scannedAt)}
                          </time>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
