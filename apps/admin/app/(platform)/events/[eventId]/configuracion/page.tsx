'use client';

import Link from 'next/link';
import { Badge, Button, EmptyState, PageHeader } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { usePublishEvent } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import styles from '@/components/event-workspace/event-workspace.module.scss';
import { formatDateTime, statusTone } from '../format';

export default function EventConfiguracionPage() {
  const toast = useToast();
  const { can } = useSession();
  const { eventId, event, hub, refetchHub } = useEventWorkspace();
  const publishMutation = usePublishEvent(eventId);
  const canWrite = can('event:write');

  if (!event) {
    return (
      <EmptyState
        title="Sin evento"
        description="No hay datos de configuración para mostrar."
        illustration="error"
        tone="danger"
      />
    );
  }

  async function handlePublish() {
    if (!canWrite) {
      toast.error('Necesitas event:write');
      return;
    }
    if (
      !confirm(
        '¿Publicar el inventario de este evento? Genera boletos vendibles a partir del mapa guardado.',
      )
    ) {
      return;
    }
    try {
      const result = await publishMutation.mutateAsync();
      toast.success(`Publicado: ${result.totalSeats} boletos en ${result.sections} zonas`);
      refetchHub();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error al publicar');
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Configuración"
        title="Ajustes del evento"
        description="Publicación e atajos al centro de mando (precios, agenda, canales)."
        actions={
          <div className={styles.actionsRow}>
            {canWrite ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={publishMutation.isPending}
                onClick={() => void handlePublish()}
              >
                {publishMutation.isPending ? 'Publicando…' : 'Publicar inventario'}
              </Button>
            ) : null}
            <Link href={eventWorkspaceHref(eventId, 'hub')}>
              <Button type="button" variant="outline" size="sm">
                Centro de mando
              </Button>
            </Link>
          </div>
        }
      />

      <dl className={styles.detailList}>
        <div className={styles.detailRow}>
          <dt>Estado</dt>
          <dd>
            <Badge tone={statusTone(event.status)} variant="soft" size="sm" dot>
              {event.status}
            </Badge>
          </dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Inicio</dt>
          <dd>{formatDateTime(event.startsAt)}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Ocupación</dt>
          <dd>
            {hub?.inventory
              ? `${hub.inventory.occupancyPercent.toLocaleString('es-MX', {
                  maximumFractionDigits: 1,
                })} %`
              : '—'}
          </dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Ofertas</dt>
          <dd>
            {'offers' in event && Array.isArray(event.offers)
              ? `${event.offers.length} en hub`
              : '—'}
          </dd>
        </div>
      </dl>

      <p className={styles.muted} style={{ marginTop: '1rem' }}>
        Precios dinámicos, ventanas de venta y marketing viven en el centro de mando
        (misma API de hub / scheduling / channels).
      </p>
    </div>
  );
}
