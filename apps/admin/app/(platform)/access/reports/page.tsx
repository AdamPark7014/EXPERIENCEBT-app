'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { calendarDaysTo, count, countdownText, eventPhase, formatEventDate } from '@/lib/event-art';
import { downloadAccessScanReport } from '@/lib/queries/access-scan-reports';
import { useEventReport } from '@/lib/queries/event-report';
import { useEvents, withoutArchived } from '@/lib/queries/events';
import { useAccessMetrics } from '@/lib/queries/metrics';
import type { EventRow } from '@/lib/platform-api';
import { isSalesRole } from '@/lib/access-ops';
import { useSession } from '@/lib/use-session';
import { downloadBlob } from '../../reports/_lib/download';
import styles from './access-reports.module.scss';

/** Sin mover la página: solo se desliza la tira, y solo al montar o al elegir. */
function showChip(node: HTMLButtonElement | null) {
  const strip = node?.parentElement;
  if (node && strip) strip.scrollLeft = node.offsetLeft - (strip.clientWidth - node.offsetWidth) / 2;
}

const DAY = 24 * 60 * 60 * 1000;

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
}

function shortDay(iso: string): string {
  const s = new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** En curso o próximo primero; si no, el último que terminó. */
function pickDefault(events: EventRow[]): EventRow | null {
  const now = Date.now();
  const current = events
    .filter((e) => eventPhase(e, now) === 'current')
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  if (current[0]) return current[0];
  return [...events].sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())[0] ?? null;
}

/** Lo que viene o está en curso primero, de lo más próximo a lo más lejano; lo terminado al final, lo reciente antes. */
function byRelevance(events: EventRow[]): EventRow[] {
  const now = Date.now();
  const past = (e: EventRow) => new Date(e.endsAt ?? e.startsAt).getTime() < now;
  const start = (e: EventRow) => new Date(e.startsAt).getTime();
  return [...events].sort((a, b) =>
    past(a) !== past(b) ? (past(a) ? 1 : -1) : past(a) ? start(b) - start(a) : start(a) - start(b),
  );
}

/**
 * Aforo (13-12-2026, Adam: «el tema del aforo no se ve bien»). Antes: rango fijo de 30 días (un evento de octubre salía
 * en ceros), aviso negro de «Vista de organizador», tabla vacía y pie con «CSV tenant-aware». Ahora es por evento: cuánta
 * gente entró contra la esperada, cuántos siguen dentro, entradas y salidas por día y por zona.
 */
export default function AccessReportsPage() {
  const { organizationId, role } = useSession();
  const seesSales = isSalesRole(role);
  const eventsQuery = useEvents();
  const events = useMemo(() => byRelevance(withoutArchived(eventsQuery.data ?? []).filter((e) => e.status.toUpperCase() !== 'CANCELLED')), [eventsQuery.data]);
  const [picked, setPicked] = useState<string | null>(null);
  const event = events.find((e) => e.id === picked) ?? pickDefault(events);
  const report = useEventReport(event?.id ?? '');
  const r = report.data;

  // Ventana del evento, redondeada al minuto para que la llave de la consulta no cambie en cada render.
  const startsAt = event?.startsAt;
  const endsAt = event?.endsAt;
  const span = useMemo(() => {
    const now = Math.floor(Date.now() / 60_000) * 60_000;
    if (!startsAt) return { from: new Date(now - 30 * DAY).toISOString(), to: new Date(now).toISOString() };
    const start = new Date(startsAt).getTime();
    const end = new Date(endsAt ?? startsAt).getTime();
    const to = Math.min(now, end + DAY);
    // La API acepta hasta 366 días y exige from < to: un evento que aún no empieza no consulta entradas.
    const from = Math.max(start - DAY, to - 365 * DAY);
    return { from: new Date(from).toISOString(), to: new Date(to).toISOString(), started: from < to };
  }, [startsAt, endsAt]);
  const metrics = useAccessMetrics(
    { organizationId: organizationId ?? undefined, from: span.from, to: span.to },
    { enabled: span.started !== false },
  );
  const [busy, setBusy] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  // Fase por fechas reales (6 h de margen): antes de abrir puertas cuenta regresiva; durante, «dentro ahora»; después, asistencia.
  const nowMs = Date.now();
  const startMs = event ? new Date(event.startsAt).getTime() : NaN;
  const notStarted = Number.isFinite(startMs) && nowMs < startMs - 6 * 60 * 60 * 1000;
  const live = event ? !notStarted && eventPhase(event) === 'current' : false;
  const daysLeft = notStarted ? calendarDaysTo(startMs, nowMs) : 0;
  const expected = r?.registration?.registered ?? r?.capacity.sold ?? 0;
  const entered = r?.registration?.entered ?? r?.capacity.entered ?? 0;
  const inside = r?.capacity.inside ?? metrics.data?.currentlyInside ?? 0;
  const capacity = r?.capacity.total ?? 0;
  const days = r?.accessByDay ?? [];
  const dayMax = Math.max(1, ...days.map((d) => Math.max(d.entries, d.exits, d.people ?? 0)));
  const zones = (metrics.data?.trafficByAccessPoint.rows ?? []).filter((z) => z.key !== 'Sin zona' && z.value > 0);
  const zoneMax = Math.max(1, ...zones.map((z) => z.value));
  const expectedZones = (r?.zones ?? []).filter((z) => z.capacity > 0);
  const gauge = live && capacity > 0 ? pct(inside, capacity) : pct(entered, expected);

  async function download() {
    if (!organizationId) return;
    setBusy(true);
    setDownloadError('');
    try {
      const { blob, filename } = await downloadAccessScanReport({
        organizationId,
        from: span.from,
        to: span.to,
        format: 'csv',
        tenantSlug: r?.organization.slug ?? 'evento',
      });
      downloadBlob(filename, blob, blob.type || 'text/csv;charset=utf-8');
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'No se pudo descargar el archivo');
    } finally {
      setBusy(false);
    }
  }

  const loading = eventsQuery.isPending || (Boolean(event) && report.isPending);

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Aforo"
        actions={
          event && entered > 0 ? (
            <button type="button" className={styles.downloadBtn} onClick={() => void download()} disabled={busy}>
              <ShellIcon name="reports" size={16} />
              {busy ? 'Preparando…' : 'Descargar entradas'}
            </button>
          ) : undefined
        }
      />

      {events.length > 1 ? (
        <div className={styles.eventPicker} role="tablist" aria-label="Evento">
          {events.map((e) => (
            <button
              key={e.id}
              type="button"
              role="tab"
              aria-selected={e.id === event?.id}
              className={styles.eventChip}
              /* En celular la tira se desliza: el evento elegido queda a la vista. */
              ref={e.id === event?.id ? showChip : undefined}
              onClick={() => setPicked(e.id)}
            >
              {e.title}
              {events.some((o) => o.id !== e.id && o.title === e.title) ? <small>{formatEventDate(e.startsAt, e.endsAt)}</small> : null}
            </button>
          ))}
        </div>
      ) : null}

      {downloadError ? (
        <p className={styles.error} role="alert">
          {downloadError}
        </p>
      ) : null}

      {eventsQuery.error ? <QueryError error={eventsQuery.error} onRetry={() => void eventsQuery.refetch()} /> : null}
      {report.error && !r ? <QueryError error={report.error} onRetry={() => void report.refetch()} /> : null}

      {loading ? (
        <div className={styles.stack} aria-busy="true">
          <Skeleton shape="rect" height={220} />
          <Skeleton shape="rect" height={260} delay={60} />
        </div>
      ) : null}

      {!loading && !event ? (
        <EmptyState tone="neutral" illustration="inbox" title="Todavía no tienes eventos" description="Aquí verás quién entra a cada evento." />
      ) : null}

      {!loading && event && r ? (
        <div className={styles.stack}>
          <section className={styles.hero} aria-labelledby="aforo-evento">
            {/* Antes de abrir no hay qué medir: los días que faltan van como una cifra más. */}
            {notStarted ? null : (
              <div
                className={styles.gauge}
                style={{ ['--p' as string]: `${gauge}` }}
                role="img"
                aria-label={live && capacity > 0 ? `${gauge}% del aforo ocupado` : `${gauge}% asistió`}
              >
                <span>
                  <b>{gauge}%</b>
                  {live && capacity > 0 ? 'ocupado' : 'asistió'}
                </span>
              </div>
            )}
            <div className={styles.heroBody}>
              <h2 id="aforo-evento">{event.title}</h2>
              <p className={styles.heroMeta}>{formatEventDate(event.startsAt, event.endsAt)}</p>
              {notStarted ? (
                <dl className={styles.stats}>
                  <div>
                    <dt>Aforo</dt>
                    <dd>
                      <Link className={styles.ddLink} href={`/events/${event.id}/access`}>
                        {count(capacity)}
                      </Link>
                    </dd>
                  </div>
                  <div>
                    <dt>{r.registration ? 'Registrados' : 'Boletos vendidos'}</dt>
                    <dd>
                      <Link className={styles.ddLink} href={seesSales ? '/orders' : `/events/${event.id}/access`}>
                        {count(expected)}
                      </Link>
                    </dd>
                  </div>
                  <div>
                    <dt>{daysLeft > 1 ? 'Faltan' : 'Empieza'}</dt>
                    <dd>
                      {countdownText(daysLeft)}
                    </dd>
                  </div>
                </dl>
              ) : (
              <dl className={styles.stats}>
                <div>
                  <dt>Entraron</dt>
                  <dd>
                      <Link className={styles.ddLink} href={`/events/${event.id}/access`}>
                        {count(entered)}
                      </Link>
                    </dd>
                </div>
                <div>
                  <dt>No vinieron</dt>
                  <dd>
                      <Link className={styles.ddLink} href={`/events/${event.id}/access`}>
                        {count(Math.max(0, expected - entered))}
                      </Link>
                    </dd>
                </div>
                <div>
                  <dt>{live ? 'Dentro ahora' : r.registration ? 'Registrados' : 'Boletos'}</dt>
                  <dd>
                      <Link className={styles.ddLink} href={seesSales ? '/orders' : `/events/${event.id}/access`}>
                        {count(live ? inside : expected)}
                      </Link>
                    </dd>
                </div>
              </dl>
              )}
            </div>
          </section>

          {notStarted && days.length === 0 ? (
            <>
              {/* Antes de abrir, lo útil es cuánta gente llega a cada zona; con una sola, ya lo dice la cifra de arriba. */}
              {expectedZones.length > 1 ? (
                <section className={styles.panel} aria-labelledby="aforo-esperado">
                  <header className={styles.panelHead}>
                    <h2 id="aforo-esperado">Gente esperada por zona</h2>
                  </header>
                  <ul className={`${styles.zones} ${styles.zonesWide}`}>
                    {expectedZones.map((z) => (
                      <li key={z.id}>
                        <div className={styles.zoneHead}>
                          <b>{z.name}</b>
                          <span>{count(z.sold)}</span>
                        </div>
                        <div className={styles.zoneBar}>
                          <span style={{ width: `${pct(z.sold, z.capacity)}%` }} />
                        </div>
                        <small>
                          {count(z.capacity)} lugares · {z.sold > 0 && pct(z.sold, z.capacity) === 0 ? 'menos de 1' : pct(z.sold, z.capacity)}% lleno
                        </small>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              <p className={styles.note}>Al abrir puertas verás aquí, al momento, quién entra y sale por día y por zona.</p>
            </>
          ) : days.length === 0 && zones.length === 0 ? (
            <EmptyState
              tone="neutral"
              illustration="inbox"
              title={live ? 'Aún no entra nadie' : 'Sin entradas registradas'}
              description="Cada escaneo en puerta aparece aquí al momento."
            />
          ) : (
            <div className={styles.grid}>
              {days.length > 0 ? (
                <section className={styles.panel} aria-labelledby="aforo-dias">
                  <header className={styles.panelHead}>
                    <h2 id="aforo-dias">Entradas por día</h2>
                    <span className={styles.legend}>
                      <i data-k="people" /> Personas <i data-k="in" /> Entradas <i data-k="out" /> Salidas
                    </span>
                  </header>
                  <div className={styles.days}>
                    {days.map((d) => (
                      <div key={d.date} className={styles.day}>
                        <div className={styles.dayBars}>
                          {d.people != null ? (
                            <span data-k="people" style={{ height: `${Math.max(3, (d.people / dayMax) * 100)}%` }} title={`${count(d.people)} personas`} />
                          ) : null}
                          <span data-k="in" style={{ height: `${Math.max(3, (d.entries / dayMax) * 100)}%` }} title={`${count(d.entries)} entradas`} />
                          <span data-k="out" style={{ height: `${Math.max(3, (d.exits / dayMax) * 100)}%` }} title={`${count(d.exits)} salidas`} />
                        </div>
                        <b>{count(d.people ?? d.entries)}</b>
                        <small>{shortDay(d.date)}</small>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {zones.length > 0 ? (
                <section className={styles.panel} aria-labelledby="aforo-zonas">
                  <header className={styles.panelHead}>
                    <h2 id="aforo-zonas">Por zona</h2>
                  </header>
                  <ul className={styles.zones}>
                    {zones.map((z) => (
                      <li key={z.key}>
                        <div className={styles.zoneHead}>
                          <b>{z.label || z.key}</b>
                          <span>{count(z.value)}</span>
                        </div>
                        <div className={styles.zoneBar}>
                          <span style={{ width: `${Math.round((z.value / zoneMax) * 100)}%` }} />
                        </div>
                        <small>{count(z.secondaryValue ?? 0)} salidas</small>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
