'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { ShellIcon } from '@/components/shell/icons';
import { eventPhase } from '@/lib/event-art';
import { useEvents } from '@/lib/queries/events';
import {
  EXTRA_KEY_LABEL,
  useImportActions,
  useImportSession,
  type ImportPlan,
  type ImportResult,
  type ImportSession,
  type RegistrationSource,
} from '@/lib/queries/data-import';
import page from '@/components/gallery/page.module.scss';
import styles from './importar.module.scss';

/**
 * Importar datos de un evento (Adam, 13-12-2026): subes Excel, CSV o un respaldo, la IA de la plataforma
 * entiende qué es cada hoja, tú revisas y se carga solo. Sin código.
 */
const ACCEPT = '.xlsx,.csv,.tsv,.txt,.json,.sql,.gz';
const NUM = new Intl.NumberFormat('es-MX');
const DATE = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Mexico_City' });

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Algo salió mal.';
}

function ImportPageInner() {
  const { orgId } = useParams<{ orgId: string }>();
  const search = useSearchParams();
  const toast = useToast();
  const eventsQuery = useEvents();
  const actions = useImportActions(orgId);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [eventId, setEventId] = useState(search.get('evento') ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [setDates, setSetDates] = useState(true);
  const [result, setResult] = useState<ImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const session = useImportSession(orgId, sessionId).data ?? null;

  const events = useMemo(
    () =>
      (eventsQuery.data ?? []).filter(
        (e) => (e.organizationId ?? e.organization?.id) === orgId && eventPhase(e) !== 'archived',
      ),
    [eventsQuery.data, orgId],
  );
  useEffect(() => {
    if (!eventId && events.length === 1) setEventId(events[0].id);
  }, [eventId, events]);

  async function addFiles(list: FileList | File[]) {
    const files = [...list];
    if (!files.length || !eventId) return;
    try {
      let current = session;
      if (!current) {
        setBusy('Preparando…');
        current = await actions.create.mutateAsync(eventId);
        setSessionId(current.id);
      }
      for (const file of files) {
        setBusy(`Leyendo ${file.name}…`);
        current = await actions.upload.mutateAsync({ id: current.id, file });
      }
      setBusy('La IA está leyendo tus datos…');
      await actions.analyze.mutateAsync(current.id);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(null);
    }
  }

  async function savePlan(plan: ImportPlan) {
    if (!session) return;
    try {
      await actions.updatePlan.mutateAsync({ id: session.id, plan });
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  async function commit() {
    if (!session) return;
    setBusy('Cargando en el evento…');
    try {
      setResult(await actions.commit.mutateAsync({ id: session.id, setEventDates: setDates }));
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(null);
    }
  }


  return (
    <div className={page.page}>
      <PageHeader bordered={false}
        title="Importar datos"
        description="Sube los registros, ventas o accesos de un evento. La IA entiende cada archivo y tú revisas antes de cargar."
        actions={
          <Link href={`/clients/${orgId}`} className={page.ghostButton}>
            Volver al cliente
          </Link>
        }
      />

      {result ? (
        <section className={`${page.panel} ${styles.done}`} aria-live="polite">
          <h2>Listo: datos cargados</h2>
          <p>
            {NUM.format(result.registrations)} registros en {result.categories}{' '}
            {result.categories === 1 ? 'categoría' : 'categorías'} y {NUM.format(result.scans)} escaneos. El panel del
            promotor y el del evento ya los muestran.
          </p>
          <div className={styles.row}>
            <Link href={`/events/${result.eventId}`} className={page.chromeButton}>
              Ver el evento
            </Link>
            <Link href={`/clients/${orgId}`} className={page.ghostButton}>
              Volver al cliente
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section className={page.panel} aria-labelledby="paso-1">
            <div className={page.panelHead}>
              <h2 id="paso-1">1. Evento y archivos</h2>
              <p>Excel (.xlsx), CSV, JSON o un respaldo de base de datos (.sql o .sql.gz). Hasta 60 MB por archivo.</p>
            </div>
            <label className={styles.field}>
              <span>Evento</span>
              <select
                value={eventId}
                disabled={!!session}
                onChange={(e) => setEventId(e.target.value)}
              >
                <option value="">Elige el evento…</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </label>
            {session?.event.hasData ? (
              <p className={styles.warn}>
                Este evento ya tiene registros. La importación solo carga en eventos vacíos: crea uno nuevo para estos datos.
              </p>
            ) : null}
            <div
              className={`${styles.drop} ${!eventId || busy ? styles.dropOff : ''}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (eventId && !busy) void addFiles(e.dataTransfer.files);
              }}
            >
              <ShellIcon name="upload" size={22} />
              <p>{busy ?? (eventId ? 'Arrastra aquí los archivos o' : 'Primero elige el evento.')}</p>
              {!busy && eventId ? (
                <button type="button" className={page.chromeButton} onClick={() => fileRef.current?.click()}>
                  Elegir archivos
                </button>
              ) : null}
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) void addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
            {session?.files.length ? (
              <ul className={styles.files}>
                {session.files.map((f) => (
                  <li key={f.name}>
                    <strong>{f.name}</strong>
                    <span>
                      {f.sheets.length} {f.sheets.length === 1 ? 'tabla' : 'tablas'} ·{' '}
                      {NUM.format(f.sheets.reduce((n, s) => n + s.rows, 0))} filas
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          {session?.plan ? (
            <PlanReview
              session={session}
              busy={!!busy || actions.updatePlan.isPending}
              onChange={(plan) => void savePlan(plan)}
            />
          ) : null}

          {session?.plan && session.preview ? (
            <section className={page.panel} aria-labelledby="paso-3">
              <div className={page.panelHead}>
                <h2 id="paso-3">3. Cargar</h2>
                <p>Se carga todo de una vez. Si algo falla, no se carga nada.</p>
              </div>
              {session.preview.eventStart ? (
                <label className={styles.check}>
                  <input type="checkbox" checked={setDates} onChange={(e) => setSetDates(e.target.checked)} />
                  <span>
                    Poner las fechas del evento según los accesos:{' '}
                    {DATE.format(new Date(session.preview.eventStart))} al{' '}
                    {DATE.format(new Date(session.preview.eventEnd ?? session.preview.eventStart))}
                  </span>
                </label>
              ) : null}
              <div className={styles.row}>
                <button
                  type="button"
                  className={page.chromeButton}
                  disabled={!!busy || session.event.hasData || session.preview.registrations === 0}
                  onClick={() => void commit()}
                >
                  {busy === 'Cargando en el evento…' ? busy : `Cargar ${NUM.format(session.preview.registrations)} registros`}
                </button>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function PlanReview({
  session,
  busy,
  onChange,
}: {
  session: ImportSession;
  busy: boolean;
  onChange: (plan: ImportPlan) => void;
}) {
  const plan = session.plan!;
  const preview = session.preview;
  const columnsOf = (sheet: string) =>
    session.files.flatMap((f) => f.sheets).find((s) => s.name === sheet)?.columns ?? [];
  const rowsOf = (sheet: string) => session.files.flatMap((f) => f.sheets).find((s) => s.name === sheet)?.rows ?? 0;

  const setReg = (i: number, patch: Partial<RegistrationSource>) =>
    onChange({ ...plan, registrations: plan.registrations.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  return (
    <section className={page.panel} aria-labelledby="paso-2">
      <div className={page.panelHead}>
        <h2 id="paso-2">2. Lo que entendió {session.aiUsed ? 'la IA' : 'el sistema'}</h2>
        <p>Revisa y corrige si algo no cuadra. Cada cambio recalcula la vista previa.</p>
      </div>
      {plan.summary ? <p className={styles.summary}>{plan.summary}</p> : null}

      {preview ? (
        <dl className={styles.kpis}>
          <div>
            <dt>Registros</dt>
            <dd>{NUM.format(preview.registrations)}</dd>
          </div>
          <div>
            <dt>Asistieron</dt>
            <dd>
              {NUM.format(preview.attended)}
              {preview.registrations ? (
                <small> · {Math.round((preview.attended / preview.registrations) * 100)} %</small>
              ) : null}
            </dd>
          </div>
          <div>
            <dt>Escaneos</dt>
            <dd>{NUM.format(preview.scans)}</dd>
          </div>
          <div>
            <dt>Con correo</dt>
            <dd>{NUM.format(preview.withEmail)}</dd>
          </div>
        </dl>
      ) : (
        <p className={styles.warn}>Falta completar el mapeo para ver cuántos registros se cargan.</p>
      )}

      {preview?.byCategory.length ? (
        <ul className={styles.cats}>
          {preview.byCategory.map((c) => (
            <li key={c.category}>
              <strong>{c.category}</strong>
              <span>
                {NUM.format(c.registrations)} registrados · {NUM.format(c.attended)} asistieron
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {preview?.warnings.map((w) => (
        <p key={w} className={styles.warn}>
          {w}
        </p>
      ))}

      {plan.registrations.map((r, i) => {
        const cols = columnsOf(r.sheet);
        const select = (value: string | null, set: (v: string | null) => void, label: string) => (
          <label className={styles.field}>
            <span>{label}</span>
            <select value={value ?? ''} disabled={busy} onChange={(e) => set(e.target.value || null)}>
              <option value="">— ninguna —</option>
              {cols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        );
        return (
          <article key={r.sheet} className={styles.sheet}>
            <header>
              <span className={styles.badge}>Registros</span>
              <h3>{r.sheet}</h3>
              <small>{NUM.format(rowsOf(r.sheet))} filas</small>
            </header>
            <div className={styles.grid}>
              <label className={styles.field}>
                <span>Categoría</span>
                <input
                  defaultValue={r.category ?? ''}
                  placeholder={r.categoryColumn ? `Columna «${r.categoryColumn}»` : 'Ej. Empresarios'}
                  disabled={busy || !!r.categoryColumn}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v !== (r.category ?? '')) setReg(i, { category: v || null });
                  }}
                />
              </label>
              {select(r.emailColumn, (v) => setReg(i, { emailColumn: v }), 'Correo')}
              {select(r.idColumn, (v) => setReg(i, { idColumn: v }), 'Folio o id')}
              {select(r.registeredAtColumn, (v) => setReg(i, { registeredAtColumn: v }), 'Fecha de registro')}
            </div>
            <p className={styles.meta}>
              Nombre: {r.nameColumns.join(' + ') || '—'} · Teléfono: {r.phoneColumns.join(' + ') || '—'}
            </p>
            {r.extraColumns.length ? (
              <ul className={styles.chips} aria-label="Datos que se guardan">
                {r.extraColumns.map((e) => (
                  <li key={e.column}>
                    <span>
                      {e.key === 'otro' ? e.label : EXTRA_KEY_LABEL[e.key] ?? e.key}
                      <small> ← {e.column}</small>
                    </span>
                    <button
                      type="button"
                      aria-label={`Quitar ${e.column}`}
                      disabled={busy}
                      onClick={() => setReg(i, { extraColumns: r.extraColumns.filter((x) => x.column !== e.column) })}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        );
      })}

      {plan.scans.map((s) => (
        <article key={s.sheet} className={styles.sheet}>
          <header>
            <span className={`${styles.badge} ${styles.badgeScan}`}>Accesos</span>
            <h3>{s.sheet}</h3>
            <small>{NUM.format(rowsOf(s.sheet))} filas</small>
          </header>
          <p className={styles.meta}>
            Persona: «{s.registrationIdColumn}»
            {s.sourceColumn ? ` según «${s.sourceColumn}»` : ''} · Hora: «{s.timeColumn}»
            {s.directionColumn ? ` · Entrada o salida: «${s.directionColumn}»` : ''}
            {s.zoneColumn ? ` · Zona: «${s.zoneColumn}»` : ''}
          </p>
        </article>
      ))}

      {plan.ignored.length ? (
        <details className={styles.ignored}>
          <summary>
            {plan.ignored.length} {plan.ignored.length === 1 ? 'tabla no se usa' : 'tablas no se usan'}
          </summary>
          <ul>
            {plan.ignored.map((x) => (
              <li key={x.sheet}>
                <strong>{x.sheet}</strong> · {x.reason}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {preview?.sample.length ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption>Así quedan los primeros registros</caption>
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Categoría</th>
                <th scope="col">Correo</th>
              </tr>
            </thead>
            <tbody>
              {preview.sample.map((r, i) => (
                <tr key={i}>
                  <td>{r.name}</td>
                  <td>{r.category}</td>
                  <td>{r.email ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

export default function ImportPage() {
  return (
    <Suspense>
      <ImportPageInner />
    </Suspense>
  );
}
