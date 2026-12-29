'use client';

import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
} from '@boletera/ui';
import {
  SALE_STATE_LABELS,
  formatLocalDateTime,
  parseLocalDateTime,
  zonedTimeToUtc,
} from '@boletera/shared';
import {
  cancelEvent,
  countEventBuyers,
  deleteSalePhase,
  getEventSchedule,
  rescheduleEvent,
  setSaleWindows,
  upsertSalePhase,
  type EventScheduleDetail,
  type SalePhaseKind,
} from '@/lib/scheduling-api';
import { useToast } from '@/components/Toast/ToastProvider';
import { ConfirmActionModal } from '../../orders/_lib/ConfirmActionModal';
import { statusTone } from './format';
import styles from './event-hub.module.scss';

const PHASE_KINDS: { value: SalePhaseKind; label: string }[] = [
  { value: 'PRESALE', label: 'Preventa con código' },
  { value: 'MEMBERS', label: 'Miembros' },
  { value: 'PUBLIC', label: 'Venta pública' },
  { value: 'LAST_MINUTE', label: 'Última hora' },
  { value: 'DOOR', label: 'Puerta' },
];

/**
 * Lo que casi siempre se quiere: si la venta general no ha abierto, una preventa de dos días que termina cuando abre;
 * si ya abrió, una rebaja en los dos días antes del evento.
 */
function newPhaseDraft(salesStartAt: string | null | undefined, startsAt: string, timezone: string) {
  const day = 86_400_000;
  const now = Date.now();
  const opens = salesStartAt ? new Date(salesStartAt).getTime() : 0;
  const presale = opens > now;
  const end = presale ? opens : new Date(startsAt).getTime();
  const start = Math.max(end - 2 * day, now);
  return {
    name: presale ? 'Preventa' : 'Última hora',
    kind: (presale ? 'PRESALE' : 'LAST_MINUTE') as SalePhaseKind,
    code: '',
    startLocal: toLocalInput(new Date(start).toISOString(), timezone),
    endLocal: toLocalInput(new Date(end).toISOString(), timezone),
    discountPercent: '',
    maxPerOrder: presale ? '4' : '',
  };
}

const PHASE_STATUS: Record<string, string> = {
  SCHEDULED: 'Programada',
  PENDING: 'Programada',
  ACTIVE: 'Abierta',
  ENDED: 'Terminó',
  CLOSED: 'Terminó',
  CANCELLED: 'Cancelada',
};

function toLocalInput(iso: string | null | undefined, timezone: string) {
  if (!iso) return '';
  return formatLocalDateTime(new Date(iso), timezone);
}

function fromLocalInput(value: string, timezone: string) {
  if (!value) return null;
  return zonedTimeToUtc(parseLocalDateTime(value), timezone).toISOString();
}

function formatWhen(iso: string | null | undefined, timezone: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  });
}

function formatDay(iso: string, timezone: string) {
  return new Date(iso)
    .toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: timezone })
    .replace('.', '');
}

type WindowFields = {
  doorsAt: string;
  endsAt: string;
  announceAt: string;
  publishAt: string;
  salesStartAt: string;
  salesEndAt: string;
};

type Props = {
  eventId: string;
  onChanged?: () => void;
  canWrite?: boolean;
};

export function ScheduleTab({ eventId, onChanged, canWrite = true }: Props) {
  const toast = useToast();
  const [data, setData] = useState<EventScheduleDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingWindows, setSavingWindows] = useState(false);
  const [windows, setWindows] = useState<WindowFields | null>(null);
  const [reschedule, setReschedule] = useState({ startLocal: '', reason: '', force: false });
  const [phaseDraft, setPhaseDraft] = useState<{
    id?: string;
    name: string;
    kind: SalePhaseKind;
    code: string;
    startLocal: string;
    endLocal: string;
    discountPercent: string;
    maxPerOrder: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [phaseToRemove, setPhaseToRemove] = useState<{ id: string; name: string } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [notify, setNotify] = useState(true);
  const buyersQuery = useQuery({
    queryKey: ['event-buyers', eventId],
    queryFn: ({ signal }) => countEventBuyers(eventId, signal),
    enabled: canWrite,
  });
  const buyers = buyersQuery.data?.people ?? 0;
  const buyersLabel = `${buyers.toLocaleString('es-MX')} ${buyers === 1 ? 'persona' : 'personas'}`;

  const timezone = data?.event.timezone ?? 'America/Mexico_City';

  const load = useCallback(() => {
    setLoadError(null);
    getEventSchedule(eventId)
      .then((detail) => {
        setData(detail);
        setWindows({
          doorsAt: toLocalInput(detail.event.doorsAt, detail.event.timezone),
          endsAt: toLocalInput(detail.event.endsAt, detail.event.timezone),
          announceAt: toLocalInput(detail.event.announceAt, detail.event.timezone),
          publishAt: toLocalInput(detail.event.publishAt, detail.event.timezone),
          salesStartAt: toLocalInput(detail.event.salesStartAt, detail.event.timezone),
          salesEndAt: toLocalInput(detail.event.salesEndAt, detail.event.timezone),
        });
        setReschedule((prev) => ({
          ...prev,
          startLocal: toLocalInput(detail.event.startsAt, detail.event.timezone),
        }));
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'No se pudo cargar la programación';
        setLoadError(message);
      });
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const nextChange = useMemo(() => {
    if (!data?.sale.nextChangeAt) return null;
    return formatWhen(data.sale.nextChangeAt, timezone);
  }, [data, timezone]);

  async function saveWindows() {
    if (!windows || !data || !canWrite) return;
    const endsAt = fromLocalInput(windows.endsAt, timezone);
    const minutes = endsAt ? Math.round((Date.parse(endsAt) - Date.parse(data.event.startsAt)) / 60_000) : null;
    if (minutes !== null && minutes <= 0) {
      toast.error('El evento tiene que terminar después de empezar');
      return;
    }
    setSavingWindows(true);
    try {
      const updated = await setSaleWindows(eventId, {
        doorsAt: fromLocalInput(windows.doorsAt, timezone),
        announceAt: fromLocalInput(windows.announceAt, timezone),
        publishAt: fromLocalInput(windows.publishAt, timezone),
        salesStartAt: fromLocalInput(windows.salesStartAt, timezone),
        salesEndAt: fromLocalInput(windows.salesEndAt, timezone),
        ...(minutes ? { durationMinutes: minutes } : {}),
      });
      setData(updated);
      toast.success('Horarios guardados');
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron guardar los horarios');
    } finally {
      setSavingWindows(false);
    }
  }

  function askReschedule() {
    if (!canWrite) return;
    if (!reschedule.startLocal || !reschedule.reason.trim()) {
      toast.error('Indica la nueva fecha y el motivo');
      return;
    }
    // Con gente que ya compró, un clic manda miles de correos: primero se confirma.
    if (buyers) setRescheduleOpen(true);
    else void submitReschedule();
  }

  async function submitReschedule() {
    setBusy(true);
    try {
      await rescheduleEvent(eventId, {
        startsAt: fromLocalInput(reschedule.startLocal, timezone)!,
        reason: reschedule.reason.trim(),
        force: reschedule.force,
        notify: notify && buyers > 0,
      });
      toast.success(notify && buyers > 0 ? `Fecha cambiada. Avisando a ${buyersLabel}.` : 'Fecha cambiada');
      setRescheduleOpen(false);
      setReschedule((prev) => ({ ...prev, reason: '', force: false }));
      load();
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo reprogramar');
    } finally {
      setBusy(false);
    }
  }

  async function submitCancel() {
    if (!canWrite) return;
    if (!cancelReason.trim()) return;
    setBusy(true);
    try {
      await cancelEvent(eventId, cancelReason.trim(), notify && buyers > 0);
      setCancelOpen(false);
      setCancelReason('');
      toast.success(notify && buyers > 0 ? `Evento cancelado. Avisando a ${buyersLabel}.` : 'Evento cancelado y ventas cerradas');
      load();
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cancelar');
    } finally {
      setBusy(false);
    }
  }

  const notifyField = buyers ? (
    <label className={styles.notifyCheck}>
      <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
      <span>
        Avisar por correo a {buyersLabel} con boleto
        <small>
          Les llega el motivo tal como lo escribiste.
          {buyersQuery.data?.waits ? ' Son muchos correos para hoy: irán saliendo por partes.' : ''}
        </small>
      </span>
    </label>
  ) : null;

  async function savePhase() {
    if (!phaseDraft || !canWrite) return;
    if (!phaseDraft.name.trim() || !phaseDraft.startLocal || !phaseDraft.endLocal) {
      toast.error('Nombre, inicio y fin son obligatorios');
      return;
    }
    if (phaseDraft.kind === 'PRESALE' && !phaseDraft.code.trim()) {
      toast.error('Escribe el código de la preventa, o elige otro tipo para que compre cualquiera.');
      return;
    }
    if (phaseDraft.endLocal <= phaseDraft.startLocal) {
      toast.error('La etapa tiene que cerrar después de abrir.');
      return;
    }
    setBusy(true);
    try {
      await upsertSalePhase(eventId, {
        id: phaseDraft.id,
        name: phaseDraft.name.trim(),
        kind: phaseDraft.kind,
        code: phaseDraft.code.trim() ? phaseDraft.code.trim().toUpperCase() : null,
        startsAt: fromLocalInput(phaseDraft.startLocal, timezone)!,
        endsAt: fromLocalInput(phaseDraft.endLocal, timezone)!,
        discountPercent: phaseDraft.discountPercent
          ? Number(phaseDraft.discountPercent)
          : null,
        maxPerOrder: phaseDraft.maxPerOrder ? Number(phaseDraft.maxPerOrder) : null,
      });
      toast.success('Etapa guardada');
      setPhaseDraft(null);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar la etapa');
    } finally {
      setBusy(false);
    }
  }

  async function removePhase(phaseId: string) {
    if (!canWrite) return;
    setBusy(true);
    try {
      await deleteSalePhase(eventId, phaseId);
      toast.success('Etapa eliminada');
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo eliminar');
    } finally {
      setBusy(false);
      setPhaseToRemove(null);
    }
  }

  if (loadError && !data) {
    return (
      <EmptyState
        title="No se pudo cargar la programación"
        description={loadError}
        illustration="error"
        tone="danger"
        action={
          <Button type="button" variant="outline" size="sm" onClick={load}>
            Reintentar
          </Button>
        }
      />
    );
  }

  if (!data || !windows) {
    return (
      <EmptyState
        title="Cargando fechas…"
        description="Un momento."
        illustration="inbox"
        size="sm"
      />
    );
  }

  return (
    <div className={styles.stack}>
      <Card variant="outline" padding="md">
        <CardHeader as="h2"
          title="Venta en línea"
          actions={
            <Badge tone={statusTone(data.sale.state)} variant="soft" size="sm" dot>
              {SALE_STATE_LABELS[data.sale.state] ?? data.sale.state}
            </Badge>
          }
        />
        <p className={styles.hint}>
          {data.sale.canPurchase ? 'El público ya puede comprar.' : 'El público todavía no puede comprar.'}
          {nextChange ? ` Cambia solo el ${nextChange}` : ''}
        </p>

        {canWrite ? null : (
        <dl className={styles.statGrid}>
          <div className={styles.statCard}>
            <dt>Función</dt>
            <dd>
              {formatWhen(data.event.startsAt, timezone)}
            </dd>
          </div>
          {data.event.doorsAt ? (
            <div className={styles.statCard}>
              <dt>Puertas</dt>
              <dd>
                {formatWhen(data.event.doorsAt, timezone)}
              </dd>
            </div>
          ) : null}
          {data.event.announceAt ? (
            <div className={styles.statCard}>
              <dt>Anuncio</dt>
              <dd>
                {formatWhen(data.event.announceAt, timezone)}
              </dd>
            </div>
          ) : null}
          {data.event.publishAt ? (
            <div className={styles.statCard}>
              <dt>Se publica solo</dt>
              <dd>
                {formatWhen(data.event.publishAt, timezone)}
              </dd>
            </div>
          ) : null}
          <div className={styles.statCard}>
            <dt>Venta abre</dt>
            <dd>
              {formatWhen(data.event.salesStartAt, timezone)}
            </dd>
          </div>
          {data.event.salesEndAt ? (
            <div className={styles.statCard}>
              <dt>Venta cierra</dt>
              <dd>
                {formatWhen(data.event.salesEndAt, timezone)}
              </dd>
            </div>
          ) : null}
        </dl>
        )}

        {data.event.seriesId ? (
          <p className={styles.hint}>
            {data.event.seriesOrder ? `Función ${data.event.seriesOrder} de una serie.` : 'Parte de una serie de funciones.'}
          </p>
        ) : null}

        {data.event.rescheduledFrom ? (
          <p className={styles.hintDanger}>
            Reprogramado desde {formatWhen(data.event.rescheduledFrom, timezone)}
            {data.event.scheduleNote ? ` · ${data.event.scheduleNote}` : ''}
          </p>
        ) : null}

        {data.conflicts.length > 0 ? (
          <p className={styles.hint}>
            En el mismo recinto y fechas:{' '}
            {data.conflicts
              .map((conflict) =>
                conflict.withTitle
                  ? `${conflict.withTitle}${conflict.startsAt ? ` (desde ${formatDay(conflict.startsAt, timezone)})` : ''}`
                  : conflict.message,
              )
              .join(' · ')}
          </p>
        ) : null}
      </Card>

      {canWrite ? (
      <Card variant="outline" padding="md">
        <CardHeader as="h2" title="Horarios" description="Lo que dejes vacío no se programa." />
        {canWrite ? (
          <>
            <div className={`${styles.formGrid} ${styles.three}`}>
              <label>
                Abren puertas
                <input
                  type="datetime-local"
                  value={windows.doorsAt}
                  onChange={(e) => setWindows({ ...windows, doorsAt: e.target.value })}
                />
              </label>
              <label>
                Venta abre
                <input
                  type="datetime-local"
                  value={windows.salesStartAt}
                  onChange={(e) => setWindows({ ...windows, salesStartAt: e.target.value })}
                />
              </label>
              <label>
                Anuncio público
                <input
                  type="datetime-local"
                  value={windows.announceAt}
                  onChange={(e) => setWindows({ ...windows, announceAt: e.target.value })}
                />
              </label>
              <label>
                Termina el evento
                <input
                  type="datetime-local"
                  value={windows.endsAt}
                  onChange={(e) => setWindows({ ...windows, endsAt: e.target.value })}
                />
              </label>
              <label>
                Venta cierra
                <input
                  type="datetime-local"
                  value={windows.salesEndAt}
                  onChange={(e) => setWindows({ ...windows, salesEndAt: e.target.value })}
                />
              </label>
              <label>
                Se publica solo
                <input
                  type="datetime-local"
                  value={windows.publishAt}
                  onChange={(e) => setWindows({ ...windows, publishAt: e.target.value })}
                />
              </label>
            </div>
            <div className={styles.actionsRow}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={savingWindows}
                onClick={() => void saveWindows()}
              >
                {savingWindows ? 'Guardando…' : 'Guardar horarios'}
              </Button>
            </div>
          </>
        ) : null}
      </Card>
      ) : null}

      <Card variant="outline" padding="md">
        <CardHeader as="h2"
          title="Preventas y etapas"
          description="Opcional. Vende antes con un código, o con descuento por tiempo limitado."
          actions={
            canWrite ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setPhaseDraft(newPhaseDraft(data.event.salesStartAt, data.event.startsAt, timezone))
                }
              >
                Agregar etapa
              </Button>
            ) : undefined
          }
        />

        {data.phases.length === 0 ? (
          <p className={styles.hint}>Hoy hay una sola venta, igual para todos.</p>
        ) : (
          <ul className={styles.phaseList} aria-label="Etapas de venta">
            {data.phases.map((phase) => {
              const kind = PHASE_KINDS.find((k) => k.value === phase.kind)?.label ?? phase.kind;
              const details = [
                kind.toLowerCase() === phase.name.toLowerCase() ? null : kind,
                phase.code ? `código ${phase.code}` : null,
                phase.discountPercent ? `${phase.discountPercent} % de descuento` : null,
                phase.maxPerOrder ? `hasta ${phase.maxPerOrder} por compra` : null,
              ].filter(Boolean);
              return (
                <li key={phase.id}>
                  <div>
                    <strong>{phase.name}</strong>{' '}
                    <Badge tone={statusTone(phase.status)} variant="soft" size="sm">
                      {PHASE_STATUS[phase.status] ?? phase.status}
                    </Badge>
                    <p>
                      Del {formatWhen(phase.startsAt, timezone)} al {formatWhen(phase.endsAt, timezone)}
                    </p>
                    {details.length > 0 ? <p>{details.join(' · ')}</p> : null}
                  </div>
                  {canWrite ? (
                        <div className={styles.actionsRow}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setPhaseDraft({
                                id: phase.id,
                                name: phase.name,
                                kind: phase.kind,
                                code: phase.code ?? '',
                                startLocal: toLocalInput(phase.startsAt, timezone),
                                endLocal: toLocalInput(phase.endsAt, timezone),
                                discountPercent:
                                  phase.discountPercent != null
                                    ? String(phase.discountPercent)
                                    : '',
                                maxPerOrder:
                                  phase.maxPerOrder != null
                                    ? String(phase.maxPerOrder)
                                    : '',
                              })
                            }
                          >
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setPhaseToRemove({ id: phase.id, name: phase.name })}
                          >
                            Eliminar
                          </Button>
                        </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {phaseDraft && canWrite ? (
          <div className={styles.phaseDraft}>
            <div className={styles.formGrid}>
              <label>
                Nombre
                <input
                  value={phaseDraft.name}
                  onChange={(e) => setPhaseDraft({ ...phaseDraft, name: e.target.value })}
                />
              </label>
              <label>
                Tipo
                <select
                  value={phaseDraft.kind}
                  onChange={(e) =>
                    setPhaseDraft({
                      ...phaseDraft,
                      kind: e.target.value as SalePhaseKind,
                    })
                  }
                >
                  {PHASE_KINDS.map((kind) => (
                    <option key={kind.value} value={kind.value}>
                      {kind.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {phaseDraft.kind === 'PRESALE' ? 'Código para comprar' : 'Código (vacío: abierta a todos)'}
                <input
                  value={phaseDraft.code}
                  onChange={(e) => setPhaseDraft({ ...phaseDraft, code: e.target.value })}
                />
              </label>
              <label>
                Abre
                <input
                  type="datetime-local"
                  value={phaseDraft.startLocal}
                  onChange={(e) =>
                    setPhaseDraft({ ...phaseDraft, startLocal: e.target.value })
                  }
                />
              </label>
              <label>
                Cierra
                <input
                  type="datetime-local"
                  value={phaseDraft.endLocal}
                  onChange={(e) =>
                    setPhaseDraft({ ...phaseDraft, endLocal: e.target.value })
                  }
                />
              </label>
              <label>
                Descuento %
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={phaseDraft.discountPercent}
                  onChange={(e) =>
                    setPhaseDraft({ ...phaseDraft, discountPercent: e.target.value })
                  }
                />
              </label>
              <label>
                Boletos por compra
                <input
                  type="number"
                  min={1}
                  value={phaseDraft.maxPerOrder}
                  onChange={(e) =>
                    setPhaseDraft({ ...phaseDraft, maxPerOrder: e.target.value })
                  }
                />
              </label>
            </div>
            <div className={styles.actionsRow} style={{ marginTop: '0.75rem' }}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void savePhase()}
              >
                Guardar etapa
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPhaseDraft(null)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      {canWrite ? (
      <Card variant="outline" padding="md">
        <CardHeader as="h2"
          title="Cambiar la fecha o cancelar"
          description="El motivo queda guardado en Auditoría."
        />
        {canWrite ? (
          <>
            <div className={`${styles.formGrid} ${styles.three}`}>
              <label>
                Nueva fecha y hora
                <input
                  type="datetime-local"
                  value={reschedule.startLocal}
                  onChange={(e) =>
                    setReschedule({ ...reschedule, startLocal: e.target.value })
                  }
                />
              </label>
              <label className={styles.wide}>
                Motivo
                <input
                  value={reschedule.reason}
                  placeholder="Ej. cambio de fecha del artista"
                  onChange={(e) =>
                    setReschedule({ ...reschedule, reason: e.target.value })
                  }
                />
              </label>
              <label className={styles.inlineCheck}>
                <input
                  type="checkbox"
                  checked={reschedule.force}
                  onChange={(e) =>
                    setReschedule({ ...reschedule, force: e.target.checked })
                  }
                />
                Cambiar aunque el recinto tenga otro evento ese día
              </label>
            </div>
            <div className={styles.actionsRow}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={askReschedule}
              >
                Cambiar fecha
              </Button>
              <Button
                type="button"
                variant="ghost"
                className={styles.pushEnd}
                size="sm"
                disabled={busy}
                onClick={() => setCancelOpen(true)}
              >
                Cancelar el evento
              </Button>
            </div>
          </>
        ) : null}
      </Card>
      ) : null}

      <ConfirmActionModal
        open={phaseToRemove !== null}
        title={`¿Eliminar «${phaseToRemove?.name ?? ''}»?`}
        description="Los boletos ya vendidos en esa etapa siguen siendo válidos."
        confirmLabel="Eliminar etapa"
        tone="danger"
        busy={busy}
        onClose={() => setPhaseToRemove(null)}
        onConfirm={() => phaseToRemove && void removePhase(phaseToRemove.id)}
      />
      <ConfirmActionModal
        open={rescheduleOpen}
        title="¿Cambiar la fecha?"
        description={`Los boletos vendidos servirán para el ${formatWhen(fromLocalInput(reschedule.startLocal, timezone), timezone)}`}
        confirmLabel="Sí, cambiar fecha"
        busy={busy}
        onClose={() => setRescheduleOpen(false)}
        onConfirm={() => void submitReschedule()}
      >
        {notifyField}
      </ConfirmActionModal>
      <ConfirmActionModal
        open={cancelOpen}
        title="¿Cancelar el evento?"
        description="Se cierra la venta en línea y en taquilla. Después podrás devolver todas las compras en línea desde Ventas."
        confirmLabel="Sí, cancelar evento"
        tone="danger"
        busy={busy}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => void submitCancel()}
      >
        <label className={styles.modalField}>
          Motivo
          <input
            value={cancelReason}
            required
            placeholder="Ej. el artista canceló su gira"
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </label>
        {notifyField}
      </ConfirmActionModal>
    </div>
  );
}
