'use client';

import { useState } from 'react';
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
import { useAccessScans, useEvents } from '@/lib/queries';
import { RequireAccessOps } from '@/components/shell/RequireAccessOps';
import { formatRelative } from '../../scanner/format';
import styles from '../access-control.module.scss';

export default function AccessValidationsPage() {
  const [eventId, setEventId] = useState('');
  const events = useEvents();
  const scans = useAccessScans({ eventId: eventId || undefined, limit: 80 });
  const rows = scans.data?.scans ?? [];

  return (
    <RequireAccessOps>
    <div className={styles.page}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Validaciones"
        description="Bitácora TicketScan — aprobados, rechazos y dirección ENTRY/EXIT."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access-control' },
          { label: 'Validaciones' },
        ]}
        actions={
          <label className={styles.field} style={{ minWidth: '14rem' }}>
            <span>Evento</span>
            <select
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              disabled={events.isPending}
            >
              <option value="">Todos</option>
              {(events.data ?? []).map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </label>
        }
      />

      <Card padding="md">
        <CardHeader
          title="Log de validación"
          description="GET /access/scans · se actualiza cada 30 s"
          actions={
            <Button type="button" size="sm" variant="outline" onClick={() => void scans.refetch()}>
              Actualizar
            </Button>
          }
        />

        {scans.isError ? (
          <EmptyState
            title="No se pudo cargar el log"
            description={scans.error instanceof Error ? scans.error.message : 'Error de API'}
            illustration="error"
            tone="danger"
          />
        ) : scans.isPending && rows.length === 0 ? (
          <EmptyState title="Cargando validaciones…" illustration="inbox" size="sm" />
        ) : rows.length === 0 ? (
          <EmptyState
            title="Sin validaciones todavía"
            description="Cada escaneo (ok o rechazo) aparece aquí. Abre el escáner en puerta para generar la primera."
            illustration="inbox"
            hints={[
              'Configura una estación en el escáner',
              'Escanea un boleto en modo Entrada o Salida',
              'Los rechazos también quedan registrados',
            ]}
            action={
              <Link href="/scanner" className={styles.note}>
                Abrir escáner en vivo →
              </Link>
            }
            secondaryAction={
              <Link href="/access-control/zones" className={styles.note}>
                Asignar zonas
              </Link>
            }
          />
        ) : (
          <div className={styles.tableWrap} role="region" aria-label="Validaciones">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Estado</th>
                  <th scope="col">Dirección</th>
                  <th scope="col">Boleto</th>
                  <th scope="col">Evento</th>
                  <th scope="col">Zona</th>
                  <th scope="col">Motivo</th>
                  <th scope="col">Cuándo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <StatusDot
                        tone={row.success ? 'success' : 'danger'}
                        label={row.success ? 'OK' : 'Rechazo'}
                      />
                    </td>
                    <td>
                      {row.direction ? (
                        <Badge
                          tone={row.direction === 'ENTRY' ? 'success' : 'accent'}
                          variant="soft"
                          size="sm"
                        >
                          {row.direction}
                        </Badge>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={styles.mono}>{row.ticketCode}</td>
                    <td>{row.eventTitle}</td>
                    <td>{row.zoneName ?? 'Sin zona'}</td>
                    <td>{row.reason && row.reason !== 'ENTRY' && row.reason !== 'EXIT' ? row.reason : '—'}</td>
                    <td>{formatRelative(row.scannedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
    </RequireAccessOps>
  );
}
