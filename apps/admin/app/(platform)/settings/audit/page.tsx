'use client';

import { useMemo, useState } from 'react';
import { Button, EmptyState, Input, PageHeader, SegmentedControl } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { readAudit, useAuditFeed, type AuditEntry, type AuditSearch } from '@/lib/queries/audit';
import { useDebounced } from '@/lib/use-debounced';
import { useSession } from '@/lib/use-session';
import { findWarnings } from './_lib/anomalies';
import { entryDetail } from './_lib/detail';
import { downloadAuditCsv } from './_lib/export';
import { actionsNamed, entryLabel, isSensitive, SENSITIVE_ACTIONS, topicActions, TOPICS } from './_lib/labels';
import styles from './audit.module.scss';

/** Más de esto en un archivo ya no lo revisa nadie: se acota con fechas. */
const MAX_DOWNLOAD = 10_000;
const WARNING_DAYS = 7;

function who(entry: AuditEntry): string {
  if (entry.userName) return entry.userName;
  return entry.userId ? 'Cuenta borrada' : 'Automático';
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Hoy';
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer';
  return date.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }),
  });
}

export default function AuditPage() {
  const { organizationId } = useSession();
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);
  const [topic, setTopic] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const needle = useDebounced(query).trim();

  const filters: AuditSearch = {
    ...topicActions(topic),
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
    q: needle || undefined,
    named: actionsNamed(needle),
  };
  const audit = useAuditFeed(organizationId, filters);
  const visible = useMemo(() => audit.data?.pages.flat() ?? [], [audit.data]);

  // Los avisos miran la última semana completa, no lo que esté filtrado en la lista.
  const [since] = useState(() => new Date(Date.now() - WARNING_DAYS * 86_400_000).toISOString());
  const recent = useAuditFeed(organizationId, { actions: SENSITIVE_ACTIONS, from: since }, 200);
  const warnings = useMemo(() => findWarnings(recent.data?.pages.flat() ?? []), [recent.data]);

  async function download() {
    if (!organizationId) return;
    setDownloading(true);
    try {
      const all = await readAudit(organizationId, filters, MAX_DOWNLOAD);
      downloadAuditCsv(all, who);
      if (all.length >= MAX_DOWNLOAD) {
        toast.info(`Se descargaron los ${MAX_DOWNLOAD.toLocaleString('es-MX')} más recientes. Elige fechas para ver los demás.`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo descargar. Intenta de nuevo.');
    } finally {
      setDownloading(false);
    }
  }

  const days = useMemo(() => {
    const groups: { label: string; entries: (AuditEntry & { times: number })[] }[] = [];
    for (const entry of visible) {
      const label = dayLabel(entry.createdAt);
      const last = groups[groups.length - 1];
      const previous = last?.entries[last.entries.length - 1];
      if (last?.label !== label) groups.push({ label, entries: [{ ...entry, times: 1 }] });
      // Lo mismo, de la misma persona, una tras otra: un renglón con cuántas veces.
      else if (
        previous &&
        previous.action === entry.action &&
        who(previous) === who(entry) &&
        entryDetail(previous) === entryDetail(entry)
      )
        previous.times += 1;
      else last.entries.push({ ...entry, times: 1 });
    }
    return groups;
  }, [visible]);

  const filtering = Boolean(needle || from || to || topic !== 'all');

  function clear() {
    setTopic('all');
    setQuery('');
    setFrom('');
    setTo('');
  }

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Auditoría"
        description="Quién cambió qué y cuándo. El punto señala lo importante; cada venta está en Ventas."
        actions={
          <Button variant="secondary" disabled={!visible.length} loading={downloading} onClick={() => void download()}>
            Descargar para Excel
          </Button>
        }
      />

      {!organizationId ? (
        <EmptyState
          title="Tu cuenta no está ligada a una organización"
          description="Pide a tu administrador que la agregue a su equipo."
        />
      ) : audit.error ? (
        <QueryError error={audit.error} onRetry={() => void audit.refetch()} />
      ) : (
        <>
          {warnings.length ? (
            <ul className={styles.warnings} aria-label="Para revisar">
              {warnings.map((warning) => (
                <li key={warning.id} data-urgent={warning.urgent}>
                  <strong>{warning.title}</strong>
                  <span>{warning.advice}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className={styles.filters}>
            <div className={styles.topics}>
              <SegmentedControl label="Tema" options={[...TOPICS]} value={topic} onValueChange={setTopic} />
            </div>
            <div className={styles.fields}>
              <Input
                label="Buscar"
                type="search"
                placeholder="Persona, correo o cambio"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <Input label="Desde" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
              <Input label="Hasta" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
            </div>
          </div>

          {audit.isPending ? (
            <QueryLoading label="Cargando el historial…" />
          ) : !visible.length ? (
            <EmptyState
              title={filtering ? 'Nada con esos filtros' : 'Todavía no hay cambios'}
              description={filtering ? 'Prueba con otra fecha o quita los filtros.' : 'Lo que haga tu equipo aparecerá aquí.'}
              action={
                filtering ? (
                  <Button variant="secondary" size="sm" onClick={clear}>
                    Quitar filtros
                  </Button>
                ) : undefined
              }
            />
          ) : (
            days.map((day) => (
              <section key={day.label} className={styles.day}>
                <h2>{day.label}</h2>
                <ul>
                  {day.entries.map((entry) => {
                    const detail = entryDetail(entry);
                    return (
                      <li key={entry.id} data-sensitive={isSensitive(entry)}>
                        <time dateTime={entry.createdAt}>
                          {new Date(entry.createdAt).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}
                        </time>
                        <span className={styles.what}>
                          <strong>{entryLabel(entry)}</strong>
                          {detail || entry.times > 1 ? (
                            <small>{[detail, entry.times > 1 ? `${entry.times} veces seguidas` : ''].filter(Boolean).join(' · ')}</small>
                          ) : null}
                        </span>
                        <span className={styles.who}>{who(entry)}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}

          {audit.hasNextPage ? (
            <Button
              className={styles.more}
              variant="secondary"
              loading={audit.isFetchingNextPage}
              onClick={() => void audit.fetchNextPage()}
            >
              Ver más antiguos
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
