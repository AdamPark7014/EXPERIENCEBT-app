'use client';

import { useState } from 'react';
import { Button } from '@boletera/ui';
import { Section } from '@boletera/ui/src/components/Section';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { isAdminRole } from '@/lib/access-ops';
import { useActiveEvents } from '@/lib/queries/events';
import {
  useReportScheduleActions,
  useReportSchedules,
  type ReportSchedule,
  type ReportScheduleInput,
} from '@/lib/queries/report-schedules';
import { useSession } from '@/lib/use-session';
import zones from '../access/zones.module.scss';
import styles from './email-reports.module.scss';

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const hourLabel = (hour: number) => `${hour % 12 || 12}:00 ${hour < 12 ? 'a. m.' : 'p. m.'}`;

const when = (r: Pick<ReportScheduleInput, 'frequency' | 'weekday' | 'hour'>) =>
  `${r.frequency === 'WEEKLY' ? `Cada ${DAYS[r.weekday ?? 1]}` : 'Diario'}, ${hourLabel(r.hour)}`;

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  });

type Form = Omit<ReportScheduleInput, 'recipients'> & { id?: string; recipients: string };

/** Reportes de ventas que llegan solos por correo. */
export function EmailReports({ organizationId }: { organizationId: string }) {
  const toast = useToast();
  const { user, role, can } = useSession();
  // El promotor solo consulta: ve a quién le llegan; los programa la administración.
  const canManage = isAdminRole(role) && can('data:export') && can('order:read');
  const schedules = useReportSchedules(organizationId);
  const events = useActiveEvents();
  const { save, remove, send } = useReportScheduleActions(organizationId);
  const [form, setForm] = useState<Form | null>(null);

  if (!canManage && !schedules.data?.length) return null;

  const busy = save.isPending || remove.isPending || send.isPending;
  const set = (patch: Partial<Form>) => setForm((prev) => (prev ? { ...prev, ...patch } : prev));

  async function attempt(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo completar');
      return false;
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const recipients = [...new Set(form.recipients.split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter(Boolean))];
    if (!recipients.length) return toast.error('Escribe al menos un correo');
    const wrong = recipients.find((v) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
    if (wrong) return toast.error(`«${wrong}» no parece un correo`);
    if (recipients.length > 10) return toast.error('Cada reporte llega a 10 correos como máximo');
    const body = { ...form, weekday: form.frequency === 'WEEKLY' ? (form.weekday ?? 1) : null, recipients };
    if (await attempt(() => save.mutateAsync(body), 'Reporte guardado')) setForm(null);
  }

  const edit = ({ id, eventId, frequency, weekday, hour, recipients, active }: ReportSchedule) =>
    setForm({ id, eventId, frequency, weekday, hour, active, recipients: recipients.join(', ') });

  const rows = schedules.data ?? [];
  // Desde la consola llegan los eventos de todos los clientes.
  const ownEvents = (events.data ?? []).filter((e) => (e.organizationId ?? e.organization?.id ?? organizationId) === organizationId);

  return (
    <Section title="Reportes por correo">
      <p className={styles.intro}>Las ventas del día o de la semana llegan solas a quien elijas.</p>
      {schedules.error ? <QueryError error={schedules.error} onRetry={() => void schedules.refetch()} /> : null}
      {rows.length ? (
        <ul className={zones.list}>
          {rows.map((r) => (
            <li key={r.id} className={zones.row}>
              <span className={zones.who}>
                <b>{r.event?.title ?? 'Todos los eventos'}</b>
                <small>{when(r)}</small>
                <small className={styles.to}>{r.recipients.join(', ')}</small>
              </span>
              <span className={zones.figures}>
                {r.active ? 'Activo' : 'En pausa'}
                <small>{r.active ? `Sigue el ${dateTime(r.nextRunAt)}` : 'No se envía'}</small>
              </span>
              {canManage ? (
                <span className={zones.actions}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void attempt(() => send.mutateAsync(r.id), 'Enviado. Llega en unos minutos.')}
                  >
                    Enviar ahora
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => edit(r)}>
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('¿Quitar este reporte? Ya no llegará a nadie.')) {
                        void attempt(() => remove.mutateAsync(r.id), 'Reporte quitado');
                      }
                    }}
                  >
                    Quitar
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {form ? (
        <form className={styles.form} onSubmit={(e) => void onSubmit(e)} noValidate>
          <label className={zones.field}>
            <span>Evento</span>
            <select value={form.eventId ?? ''} onChange={(e) => set({ eventId: e.target.value || null })}>
              <option value="">Todos los eventos</option>
              {ownEvents.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </label>
          <label className={zones.field}>
            <span>Cada cuándo</span>
            <select
              value={form.frequency === 'WEEKLY' ? String(form.weekday ?? 1) : 'DAILY'}
              onChange={(e) =>
                set(
                  e.target.value === 'DAILY'
                    ? { frequency: 'DAILY', weekday: null }
                    : { frequency: 'WEEKLY', weekday: Number(e.target.value) },
                )
              }
            >
              <option value="DAILY">Diario, con lo de ayer</option>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <option key={d} value={d}>
                  Cada {DAYS[d]}, con los últimos 7 días
                </option>
              ))}
            </select>
          </label>
          <label className={zones.field}>
            <span>
              Hora <small>centro de México</small>
            </span>
            <select value={form.hour} onChange={(e) => set({ hour: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
          </label>
          <label className={`${zones.field} ${styles.wide}`}>
            <span>
              Correos <small>separados por coma, hasta 10</small>
            </span>
            <textarea
              rows={2}
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={form.recipients}
              onChange={(e) => set({ recipients: e.target.value })}
            />
          </label>
          {form.id ? (
            <label className={`${zones.choice} ${styles.wide}`}>
              <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
              Activo
            </label>
          ) : null}
          <div className={`${zones.actions} ${styles.wide}`}>
            <Button type="submit" size="sm" disabled={busy}>
              Guardar
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setForm(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : !canManage ? null : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={styles.add}
          onClick={() =>
            setForm({ eventId: null, frequency: 'DAILY', weekday: null, hour: 8, active: true, recipients: user?.email ?? '' })
          }
        >
          Programar un reporte
        </Button>
      )}
    </Section>
  );
}
