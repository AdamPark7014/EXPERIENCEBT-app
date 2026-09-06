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

/** Canonical devices page — POS terminals + honest scanner-station stub. */
export default function AccessDevicesPage() {
  const devices = useAccessDevices();
  const rows = devices.data?.devices ?? [];

  return (
    <RequireAccessOps>
      <div className={styles.page}>
        <PageHeader
          eyebrow="Control de accesos"
          title="Dispositivos y terminales"
          description="Estado de hardware de piso. POS reales; estaciones de escáner aún sin modelo en DB."
          breadcrumbs={[
            { label: 'Inicio', href: '/dashboard' },
            { label: 'Control de accesos', href: '/access' },
            { label: 'Dispositivos' },
          ]}
        />

        {devices.data?.note ? <p className={styles.stubBanner}>{devices.data.note}</p> : null}

        <Card padding="md">
          <CardHeader
            title="Terminales POS"
            description="PosTerminal de taquilla · lastSyncAt como heartbeat"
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
              description="No hay PosTerminal en esta organización. La taquilla crea el primero al iniciar caja; el escáner web no registra dispositivo en servidor todavía."
              illustration="inbox"
              hints={[
                'Abrir taquilla.{slug} e iniciar terminal',
                'O usar el escáner web como estación de puerta (nombre local)',
              ]}
              action={
                <Link href="/scanner" className={styles.note}>
                  Configurar estación en escáner →
                </Link>
              }
              secondaryAction={
                <Link href="/staff" className={styles.note}>
                  Invitar rol SCANNER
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
            description="Stub honesto — no existe ScannerDevice / heartbeat en el esquema"
          />
          <EmptyState
            title="Registrar primer dispositivo de puerta"
            description="Hoy el nombre de estación vive en localStorage del navegador (campo Estación del escáner). Cuando exista un modelo de dispositivo, el registro y el heartbeat aparecerán aquí."
            illustration="inbox"
            hints={[
              'Abrir /scanner y poner nombre a la estación',
              'Usar contraste alto y modo Entrada/Salida en puerta',
              'Zebra / DataWedge sigue el camino legacy de registro-api',
            ]}
            action={
              <Link href="/scanner" className={styles.note}>
                Abrir escáner y nombrar estación →
              </Link>
            }
          />
        </Card>
      </div>
    </RequireAccessOps>
  );
}
