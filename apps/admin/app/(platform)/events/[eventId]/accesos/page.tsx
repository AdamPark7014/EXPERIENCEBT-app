'use client';

import { Badge, EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { useAccessScans } from '@/lib/queries';
import styles from '@/components/event-workspace/event-workspace.module.scss';

export default function EventAccesosPage() {
  const { eventId } = useEventWorkspace();
  const scansQuery = useAccessScans({ eventId, limit: 50 });

  const scans = scansQuery.data?.scans ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Accesos"
        title="Escaneos del evento"
        description="Fuente: GET /access/scans?eventId=…"
      />

      {scansQuery.isPending ? (
        <Skeleton shape="rect" height={160} />
      ) : scansQuery.error ? (
        <EmptyState
          title="No se pudieron cargar los accesos"
          description={
            scansQuery.error instanceof Error
              ? scansQuery.error.message
              : 'Error al consultar /access/scans.'
          }
          illustration="error"
          tone="danger"
        />
      ) : scans.length === 0 ? (
        <EmptyState
          title="Sin escaneos registrados"
          description="No hay lecturas de puerta para este eventId todavía."
          illustration="inbox"
        />
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Hora</th>
                <th>Resultado</th>
                <th>Dirección</th>
                <th>Zona</th>
                <th>Boleto</th>
                <th>Estación</th>
              </tr>
            </thead>
            <tbody>
              {scans.map((scan) => (
                <tr key={scan.id}>
                  <td>
                    {new Date(scan.scannedAt).toLocaleString('es-MX', {
                      dateStyle: 'short',
                      timeStyle: 'medium',
                      timeZone: 'America/Mexico_City',
                    })}
                  </td>
                  <td>
                    <Badge
                      tone={scan.success ? 'success' : 'danger'}
                      variant="soft"
                      size="sm"
                    >
                      {scan.success ? 'OK' : scan.reason || 'Falló'}
                    </Badge>
                  </td>
                  <td>{scan.direction ?? '—'}</td>
                  <td>{scan.zoneName ?? '—'}</td>
                  <td>{scan.ticketCode}</td>
                  <td>{scan.scannedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
