'use client';

import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  StatusDot,
} from '@boletera/ui';
import { useAccessDevices } from '@/lib/queries';
import { RequireAccessOps } from '@/components/shell/RequireAccessOps';
import { formatRelative } from '../../scanner/format';
import styles from '../../access-control/access-control.module.scss';

function toneForStatus(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  const s = status.toUpperCase();
  if (s === 'READY' || s === 'ONLINE' || s === 'ACTIVE') return 'success';
  if (s === 'OFFLINE' || s === 'DISABLED') return 'danger';
  if (s.includes('SYNC') || s === 'BUSY') return 'warning';
  return 'neutral';
}

/** Canonical devices page — POS terminals + scanner stations (próximamente). */
export default function AccessDevicesPage() {
  const devices = useAccessDevices();
  const rows = devices.data?.devices ?? [];

  return (
    <RequireAccessOps>
      <div className={styles.page}>
        <PageHeader
          eyebrow="Control de accesos"
          title="Dispositivos y terminales"
          description="Estado de terminales de piso y estaciones de puerta."
          breadcrumbs={[
            { label: 'Inicio', href: '/dashboard' },
            { label: 'Control de accesos', href: '/access' },
            { label: 'Dispositivos' },
          ]}
        />

        <Card padding="md">
          <CardHeader
            title="Terminales POS"
            description="Terminales de taquilla · último sync como heartbeat"
            actions={
              <Badge tone={rows.length ? 'success' : 'neutral'} variant="soft" size="sm">
                {rows.length} dispositivo(s)
              </Badge>
            }
          />

          {devices.isError ? (
            <EmptyState
              title="No se pudieron cargar dispositivos"
              description={
                devices.error instanceof Error ? devices.error.message : 'Error de API'
              }
              illustration="error"
              tone="danger"
              action={
                <Button type="button" size="sm" onClick={() => void devices.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : devices.isPending && rows.length === 0 ? (
            <EmptyState title="Cargando terminales…" illustration="inbox" size="sm" />
          ) : rows.length === 0 ? (
            <EmptyState
              title="Sin terminales registrados"
              description="No hay terminales de taquilla en esta organización. Se registran al iniciar caja en el POS."
              illustration="inbox"
              hints={[
                'Abrir taquilla e iniciar terminal',
                'El escáner web opera como estación de puerta local',
              ]}
              action={
                <Link href="/scanner" className={styles.note}>
                  Ir al escáner →
                </Link>
              }
              secondaryAction={
                <Link href="/staff" className={styles.note}>
                  Invitar personal de acceso
                </Link>
              }
            />
          ) : (
            <ul className={styles.deviceList} aria-label="Terminales">
              {rows.map((device) => (
                <li key={device.id} className={styles.deviceRow}>
                  <div className={styles.deviceMeta}>
                    <StatusDot
                      tone={toneForStatus(device.status)}
                      pulse={device.status.toUpperCase() === 'READY'}
                      label={device.name}
                    />
                    <span>
                      {device.locationName}
                      {device.offlineMode ? ' · offline' : ''}
                    </span>
                  </div>
                  <div className={styles.deviceMeta} style={{ textAlign: 'right' }}>
                    <Badge tone={toneForStatus(device.status)} variant="soft" size="sm">
                      {device.status}
                    </Badge>
                    <span>Sync {formatRelative(device.lastHeartbeatAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card padding="md">
          <CardHeader
            title="Estaciones de escáner"
            description="Registro y heartbeat de dispositivos de puerta en el servidor"
          />
          <EmptyState
            title="Próximamente"
            description="El nombre de estación se configura hoy en el escáner del navegador. El inventario centralizado de puertas llegará en una próxima versión."
            illustration="inbox"
            action={
              <Link href="/scanner" className={styles.note}>
                Abrir escáner →
              </Link>
            }
          />
        </Card>
      </div>
    </RequireAccessOps>
  );
}
