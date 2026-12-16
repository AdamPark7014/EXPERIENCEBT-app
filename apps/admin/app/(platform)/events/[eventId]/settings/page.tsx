'use client';

import Link from 'next/link';
import { channelLabel, statusLabel } from '@/lib/event-art';
import { Badge, Button, EmptyState, PageHeader } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { GatewayPanel } from '@/components/payments/GatewayPanel';
import { SaleModePanel } from '@/components/seat-map/SaleModePanel';
import { SaleSettingsPanel } from '@/components/event-workspace/SaleSettingsPanel';
import { DuplicateEventPanel } from '@/components/event-workspace/DuplicateEventPanel';
import { CompsPanel } from '@/components/event-workspace/CompsPanel';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import { usePublishEvent } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import styles from '@/components/event-workspace/event-workspace.module.scss';
import { formatCount, formatDateTime, formatPercentPoints, statusTone } from '../format';

const SECTIONS = [
  { id: 'general', label: 'General' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'pasarela', label: 'Pasarela' },
  { id: 'operacion', label: 'Operación' },
  { id: 'publicacion', label: 'Publicación' },
] as const;

export default function EventSettingsPage() {
  const toast = useToast();
  const { can } = useSession();
  const { eventId, event, hub, hubPending, refetchHub } = useEventWorkspace();
  const publishMutation = usePublishEvent(eventId);
  const canWrite = can('event:write');

  if (!event && !hubPending) {
    return (
      <EmptyState
        title="Sin evento"
        description="No hay datos de configuración para mostrar."
        illustration="error"
        tone="danger"
      />
    );
  }

  if (!event) {
    return (
      <EmptyState
        title="Cargando configuración…"
        description="Un momento."
        illustration="inbox"
      />
    );
  }

  const offers = 'offers' in event && Array.isArray(event.offers) ? event.offers : [];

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
        title="Ajustes del evento"
        description="Publicación, fechas y operación del evento."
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

      <nav className={moduleStyles.sectionNav} aria-label="Secciones de configuración">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className={moduleStyles.sectionNavLink}>
            {section.label}
          </a>
        ))}
      </nav>

      <section id="general" className={moduleStyles.settingsSection}>
        <h2 className={moduleStyles.settingsSectionTitle}>General</h2>
        <dl className={styles.detailList}>
          <div className={styles.detailRow}>
            <dt>Título</dt>
            <dd>{event.title}</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Slug</dt>
            <dd className={moduleStyles.mono}>{event.slug}</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Estado</dt>
            <dd>
              <Badge tone={statusTone(event.status)} variant="soft" size="sm" dot>
                {statusLabel(event.status)}
              </Badge>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Inicio</dt>
            <dd>{formatDateTime(event.startsAt)}</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Venue</dt>
            <dd>{event.venue?.name ?? event.venueId ?? '—'}</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Capacidad</dt>
            <dd>{formatCount(event.totalCapacity)}</dd>
          </div>
        </dl>
      </section>

      <section id="duplicar" className={moduleStyles.settingsSection}>
        <DuplicateEventPanel eventId={eventId} title={event.title} startsAt={String(event.startsAt)} />
      </section>

      <section id="ventas" className={moduleStyles.settingsSection}>
        <h2 className={moduleStyles.settingsSectionTitle}>Ventas</h2>
        {offers.length > 0 ? (
          <div className={styles.tableWrap}>
            <table className={moduleStyles.tableDense}>
              <thead>
                <tr>
                  <th>Oferta</th>
                  <th>Zona</th>
                  <th>Precio base</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((offer) => (
                  <tr key={offer.id}>
                    <td>{offer.name}</td>
                    <td>{offer.zone}</td>
                    <td>{offer.basePrice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={moduleStyles.muted}>
            Sin ofertas en el hub. Configúralas en el centro de mando.
          </p>
        )}
        {(hub?.channels?.length ?? 0) > 0 ? (
          <div className={styles.tableWrap} style={{ marginTop: '0.85rem' }}>
            <table className={moduleStyles.tableDense}>
              <thead>
                <tr>
                  <th>Canal</th>
                  <th>Órdenes</th>
                  <th>Ingreso</th>
                </tr>
              </thead>
              <tbody>
                {hub!.channels.map((row) => (
                  <tr key={row.channel}>
                    <td>{channelLabel(row.channel)}</td>
                    <td>{formatCount(row._count)}</td>
                    <td>{row._sum.totalAmount ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <div className={styles.quickLinks}>
          <Link href={eventWorkspaceHref(eventId, 'sales')}>
            <Button type="button" variant="outline" size="sm">
              Ir a ventas
            </Button>
          </Link>
          <Link href={eventWorkspaceHref(eventId, 'channels')}>
            <Button type="button" variant="outline" size="sm">
              Ir a canales
            </Button>
          </Link>
        </div>
      </section>

      <section id="venta-compra" className={moduleStyles.settingsSection}>
        <SaleSettingsPanel eventId={eventId} />
      </section>

      <section id="cortesias" className={moduleStyles.settingsSection}>
        <CompsPanel
          eventId={eventId}
          offers={offers.map((o) => {
            // El API manda el restante aunque el tipo del panel no lo declare; sin él, el servidor revisa.
            const remaining = (o as { remainingQuantity?: unknown }).remainingQuantity;
            return {
              id: String(o.id),
              name: String(o.name),
              remainingQuantity: typeof remaining === 'number' ? remaining : null,
            };
          })}
        />
      </section>

      <section id="modo-venta" className={moduleStyles.settingsSection}>
        <SaleModePanel eventId={eventId} />
      </section>

      <section id="pasarela" className={moduleStyles.settingsSection}>
        <GatewayPanel eventId={eventId} />
      </section>

      <section id="operacion" className={moduleStyles.settingsSection}>
        <h2 className={moduleStyles.settingsSectionTitle}>Operación</h2>
        <dl className={styles.detailList}>
          <div className={styles.detailRow}>
            <dt>Inventario</dt>
            <dd>
              {hub?.inventory
                ? `${formatCount(hub.inventory.sold)} / ${formatCount(hub.inventory.total)}`
                : '—'}
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Ocupación</dt>
            <dd>
              {hub?.inventory
                ? formatPercentPoints(hub.inventory.occupancyPercent)
                : '—'}
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Disponibles</dt>
            <dd>{hub?.inventory ? formatCount(hub.inventory.available) : '—'}</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>En hold</dt>
            <dd>{hub?.inventory ? formatCount(hub.inventory.held) : '—'}</dd>
          </div>
        </dl>
        <div className={styles.quickLinks}>
          <Link href={eventWorkspaceHref(eventId, 'box-office')}>
            <Button type="button" variant="outline" size="sm">
              Taquillas
            </Button>
          </Link>
          <Link href={eventWorkspaceHref(eventId, 'access')}>
            <Button type="button" variant="outline" size="sm">
              Accesos
            </Button>
          </Link>
          <Link href={eventWorkspaceHref(eventId, 'hub')}>
            <Button type="button" variant="outline" size="sm">
              Agenda / precios (hub)
            </Button>
          </Link>
        </div>
      </section>

      <section id="publicacion" className={moduleStyles.settingsSection}>
        <h2 className={moduleStyles.settingsSectionTitle}>Publicación</h2>
        <dl className={styles.detailList}>
          <div className={styles.detailRow}>
            <dt>Estado actual</dt>
            <dd>
              <Badge tone={statusTone(event.status)} variant="soft" size="sm" dot>
                {statusLabel(event.status)}
              </Badge>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Acción</dt>
            <dd>
              {canWrite
                ? 'POST /events/:id/publish genera boletos desde el mapa guardado.'
                : 'Solo lectura — necesitas event:write para publicar.'}
            </dd>
          </div>
        </dl>
        <div className={styles.quickLinks}>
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
          <Link href={eventWorkspaceHref(eventId, 'public-page')}>
            <Button type="button" variant="outline" size="sm">
              Vista página pública
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
