'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  EmptyState,
  KpiCard,
  PageHeader,
  StatusDot,
  type StatusTone,
} from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useAccessTerminals,
  useRegisterTerminal,
  useTerminalHeartbeat,
  type AccessTerminal,
  type TerminalHeartbeat,
  type TerminalKind,
} from '@/lib/queries/terminals';
import { useSession } from '@/lib/use-session';
import styles from './devices.module.scss';

const KIND_OPTIONS: { value: TerminalKind; label: string }[] = [
  { value: 'SCANNER', label: 'Escáner / puerta' },
  { value: 'POS', label: 'Terminal POS' },
  { value: 'ACCESS', label: 'Acceso / control' },
];

function kindLabel(kind: TerminalKind): string {
  return KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind;
}

function statusTone(status: AccessTerminal['status']): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'READY':
      return 'success';
    case 'MAINTENANCE':
      return 'warning';
    case 'OFFLINE':
    case 'DISABLED':
      return 'danger';
    default:
      return 'neutral';
  }
}

function heartbeatTone(heartbeat: TerminalHeartbeat): StatusTone {
  switch (heartbeat) {
    case 'online':
      return 'success';
    case 'stale':
      return 'warning';
    case 'offline':
      return 'danger';
    default:
      return 'neutral';
  }
}

function heartbeatLabel(heartbeat: TerminalHeartbeat): string {
  switch (heartbeat) {
    case 'online':
      return 'En línea';
    case 'stale':
      return 'Latido atrasado';
    case 'offline':
      return 'Sin latido';
    default:
      return 'Sin sincronizar';
  }
}

function formatRelative(iso: string | null, now = Date.now()): string {
  if (!iso) return 'Nunca';
  const age = Math.max(0, now - new Date(iso).getTime());
  const minutes = Math.floor(age / 60_000);
  if (minutes < 1) return 'hace segundos';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.floor(hours / 24)} d`;
}

export default function AccessDevicesPage() {
  const { organizationId } = useSession();
  const toast = useToast();
  const terminalsQuery = useAccessTerminals(organizationId);
  const register = useRegisterTerminal(organizationId ?? '');
  const heartbeat = useTerminalHeartbeat(organizationId ?? '');

  const [name, setName] = useState('');
  const [locationName, setLocationName] = useState('');
  const [kind, setKind] = useState<TerminalKind>('SCANNER');
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const items = terminalsQuery.data?.items ?? [];
  const kpis = useMemo(() => {
    const online = items.filter((item) => item.heartbeat === 'online').length;
    const stale = items.filter((item) => item.heartbeat === 'stale').length;
    const offline = items.filter(
      (item) => item.heartbeat === 'offline' || item.heartbeat === 'never',
    ).length;
    return { total: items.length, online, stale, offline };
  }, [items]);

  async function handleRegister(event: FormEvent) {
    event.preventDefault();
    if (!organizationId) return;
    const trimmedName = name.trim();
    const trimmedLocation = locationName.trim();
    if (trimmedName.length < 2 || trimmedLocation.length < 2) {
      setFormError('Nombre y ubicación son obligatorios (mín. 2 caracteres).');
      return;
    }
    setFormError(null);
    try {
      await register.mutateAsync({
        name: trimmedName,
        locationName: trimmedLocation,
        kind,
      });
      setName('');
      setLocationName('');
      setKind('SCANNER');
      setFormOpen(false);
      toast.success('Dispositivo registrado');
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'No se pudo registrar el dispositivo.',
      );
    }
  }

  async function handleHeartbeat(terminalId: string) {
    try {
      await heartbeat.mutateAsync(terminalId);
      toast.success('Latido registrado');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'No se pudo registrar el latido.',
      );
    }
  }

  function openRegisterForm() {
    setFormOpen(true);
    setFormError(null);
  }

  return (
    <div className={styles.wrap}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Dispositivos / Terminales"
        description="Escáneres de puerta y terminales POS de acceso. Latido vía lastSyncAt."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access-control' },
          { label: 'Dispositivos' },
        ]}
        actions={
          <div className={styles.headerActions}>
            <Link href="/access-control">
              <Button type="button" variant="ghost">
                Volver al hub
              </Button>
            </Link>
            <Button type="button" onClick={openRegisterForm}>
              Registrar dispositivo
            </Button>
          </div>
        }
      />

      {terminalsQuery.isError ? (
        <QueryError
          error={terminalsQuery.error}
          onRetry={() => {
            void terminalsQuery.refetch();
          }}
        />
      ) : null}

      <section className={styles.kpiRow} aria-label="Resumen de dispositivos">
        <KpiCard
          label="Registrados"
          value={terminalsQuery.isPending ? '—' : String(kpis.total)}
          hint="PosTerminal en la organización"
        />
        <KpiCard
          label="En línea"
          value={terminalsQuery.isPending ? '—' : String(kpis.online)}
          hint="Latido ≤ 2 min"
        />
        <KpiCard
          label="Atrasados"
          value={terminalsQuery.isPending ? '—' : String(kpis.stale)}
          hint="Latido 2–15 min"
        />
        <KpiCard
          label="Sin latido"
          value={terminalsQuery.isPending ? '—' : String(kpis.offline)}
          hint="> 15 min o nunca"
        />
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div>
            <h2>Flota de acceso</h2>
            <p>
              Modelo Prisma <code>PosTerminal</code>
              {terminalsQuery.data?.generatedAt
                ? ` · actualizado ${formatRelative(terminalsQuery.data.generatedAt)}`
                : null}
            </p>
          </div>
          {!formOpen ? (
            <Button type="button" size="sm" onClick={openRegisterForm}>
              Registrar
            </Button>
          ) : null}
        </div>

        {formOpen ? (
          <form className={styles.form} onSubmit={(event) => void handleRegister(event)}>
            <div className={styles.field}>
              <label htmlFor="device-name">Nombre</label>
              <input
                id="device-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ej. Escáner puerta 1"
                autoComplete="off"
                required
                minLength={2}
                maxLength={120}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="device-location">Ubicación</label>
              <input
                id="device-location"
                value={locationName}
                onChange={(event) => setLocationName(event.target.value)}
                placeholder="Ej. Acceso norte"
                autoComplete="off"
                required
                minLength={2}
                maxLength={120}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="device-kind">Tipo</label>
              <select
                id="device-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as TerminalKind)}
              >
                {KIND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.formActions}>
              <Button type="submit" disabled={register.isPending}>
                {register.isPending ? 'Registrando…' : 'Guardar stub'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setFormOpen(false);
                  setFormError(null);
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : null}

        {formError ? (
          <p className={styles.errorBanner} role="alert">
            {formError}
          </p>
        ) : null}

        {terminalsQuery.isPending && items.length === 0 ? (
          <p className={styles.location} role="status">
            Cargando dispositivos…
          </p>
        ) : items.length === 0 ? (
          <EmptyState
            title="Registrar primer dispositivo"
            description="Aún no hay terminales POS ni escáneres registrados en esta organización. Crea un stub para ver latido y estado."
            illustration="inbox"
            action={
              <Button type="button" onClick={openRegisterForm}>
                Registrar primer dispositivo
              </Button>
            }
          />
        ) : (
          <ul className={styles.list} aria-label="Dispositivos registrados">
            {items.map((terminal) => (
              <li key={terminal.id} className={styles.row}>
                <div className={styles.meta}>
                  <div className={styles.titleRow}>
                    <strong>{terminal.name}</strong>
                    <Badge tone={statusTone(terminal.status)} variant="soft" size="sm">
                      {terminal.status}
                    </Badge>
                    <Badge tone="neutral" variant="outline" size="sm">
                      {kindLabel(terminal.kind)}
                    </Badge>
                  </div>
                  <span className={styles.location}>
                    {terminal.locationName}
                    {terminal.sessionCount > 0
                      ? ` · ${terminal.sessionCount} sesiones`
                      : null}
                  </span>
                </div>
                <div className={styles.heartbeat}>
                  <span className={styles.heartbeatLabel}>
                    <StatusDot
                      tone={heartbeatTone(terminal.heartbeat)}
                      pulse={terminal.heartbeat === 'online'}
                      label={heartbeatLabel(terminal.heartbeat)}
                    />
                  </span>
                  <span>Último latido {formatRelative(terminal.lastSyncAt)}</span>
                </div>
                <div className={styles.rowActions}>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={heartbeat.isPending}
                    onClick={() => void handleHeartbeat(terminal.id)}
                  >
                    Latido
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
