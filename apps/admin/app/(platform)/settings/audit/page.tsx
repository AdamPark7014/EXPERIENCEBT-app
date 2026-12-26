'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { Button, EmptyState, Input, PageHeader, SegmentedControl } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { useAuditLog, type AuditEntry } from '@/lib/queries/audit';
import { useSession } from '@/lib/use-session';
import { findWarnings } from './_lib/anomalies';
import { entryDetail } from './_lib/detail';
import { downloadAuditCsv } from './_lib/export';
import { actionTopic, entryLabel, isSensitive, TOPICS } from './_lib/labels';
import styles from './audit.module.scss';

const PAGE = 80;
/** Tope de la API por consulta. */
const MAX = 200;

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
  const [limit, setLimit] = useState(PAGE);
  const [topic, setTopic] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const needle = useDeferredValue(query).trim().toLowerCase();

  const audit = useAuditLog(organizationId, limit);
  const loaded = audit.data ?? [];
  const entries = useMemo(
    () => (audit.data ?? []).filter((entry) => actionTopic(entry.action) !== 'system'),
    [audit.data],
  );
  const warnings = useMemo(() => findWarnings(entries), [entries]);

  const visible = useMemo(() => {
    const start = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
    const end = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;
    return entries.filter((entry) => {
      const at = new Date(entry.createdAt).getTime();
      if (at < start || at > end) return false;
      if (topic !== 'all' && actionTopic(entry.action) !== topic) return false;
      if (!needle) return true;
      return `${entryLabel(entry)} ${entryDetail(entry)} ${who(entry)}`.toLowerCase().includes(needle);
    });
  }, [entries, from, needle, to, topic]);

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
        description="Quién hizo qué y cuándo. El punto señala los cambios importantes."
        actions={
          <Button variant="secondary" disabled={!visible.length} onClick={() => downloadAuditCsv(visible, who)}>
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

          {loaded.length >= limit && limit < MAX ? (
            <Button className={styles.more} variant="secondary" loading={audit.isFetching} onClick={() => setLimit(MAX)}>
              Ver más antiguos
            </Button>
          ) : loaded.length >= MAX ? (
            <p className={styles.note}>Se muestran los últimos {MAX} registros.</p>
          ) : null}
        </>
      )}
    </div>
  );
}
