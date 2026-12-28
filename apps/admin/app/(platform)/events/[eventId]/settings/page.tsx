'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, EmptyState, Section } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { GatewayPanel } from '@/components/payments/GatewayPanel';
import { SaleModePanel } from '@/components/seat-map/SaleModePanel';
import { QueuePanel } from '@/components/event-workspace/QueuePanel';
import { SaleSettingsPanel } from '@/components/event-workspace/SaleSettingsPanel';
import { DuplicateEventPanel } from '@/components/event-workspace/DuplicateEventPanel';
import { CompsPanel } from '@/components/event-workspace/CompsPanel';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import { usePublishEvent } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import { ConfirmActionModal } from '../../../orders/_lib/ConfirmActionModal';

const SECTIONS = [
  { id: 'venta-compra', label: 'Reglas de compra' },
  { id: 'fila', label: 'Fila virtual' },
  { id: 'modo-venta', label: 'Modo de venta' },
  { id: 'pasarela', label: 'Cobros' },
  { id: 'cortesias', label: 'Cortesías' },
  { id: 'boletos', label: 'Boletos del mapa' },
  { id: 'duplicar', label: 'Duplicar' },
] as const;

/** Lo que se ajusta una vez por evento. Fechas, zonas y precios tienen su propia sección. */
export default function EventSettingsPage() {
  const toast = useToast();
  const { can, status } = useSession();
  const { eventId, event, hubPending, refetchHub } = useEventWorkspace();
  const publishMutation = usePublishEvent(eventId);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const canWrite = can('event:write');
  const router = useRouter();

  // El promotor consulta; no se le enseña un formulario apagado que no puede usar.
  useEffect(() => {
    if (status === 'authenticated' && !canWrite) router.replace(`/events/${eventId}`);
  }, [canWrite, eventId, router, status]);

  if (!canWrite) return null;

  if (!event) {
    return hubPending ? (
      <EmptyState title="Cargando configuración…" description="Un momento." illustration="inbox" />
    ) : (
      <EmptyState
        title="No encontramos el evento"
        description="Vuelve a la lista de eventos y ábrelo de nuevo."
        illustration="error"
        tone="danger"
      />
    );
  }

  const offers = 'offers' in event && Array.isArray(event.offers) ? event.offers : [];

  async function handlePublish() {
    try {
      const result = await publishMutation.mutateAsync();
      toast.success(
        `Listo: ${result.totalSeats.toLocaleString('es-MX')} boletos en ${result.sections} ${result.sections === 1 ? 'zona' : 'zonas'}`,
      );
      refetchHub();
      setConfirmPublish(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron crear los boletos. Intenta de nuevo.');
    }
  }

  return (
    <div>
      <nav className={moduleStyles.sectionNav} aria-label="Secciones de configuración">
        {SECTIONS.filter((section) => section.id !== 'boletos' || canWrite).map((section) => (
          <a key={section.id} href={`#${section.id}`} className={moduleStyles.sectionNavLink}>
            {section.label}
          </a>
        ))}
      </nav>

      <section id="venta-compra" className={moduleStyles.settingsSection}>
        <SaleSettingsPanel eventId={eventId} />
      </section>

      <section id="fila" className={moduleStyles.settingsSection}>
        <QueuePanel eventId={eventId} />
      </section>

      <section id="modo-venta" className={moduleStyles.settingsSection}>
        <SaleModePanel eventId={eventId} />
      </section>

      <section id="pasarela" className={moduleStyles.settingsSection}>
        <GatewayPanel eventId={eventId} />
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

      {canWrite ? (
        <section id="boletos" className={moduleStyles.settingsSection}>
          <Section
            title="Boletos del mapa"
            description="Solo para eventos con asientos numerados: crea un boleto por cada asiento del mapa. Hazlo otra vez si cambias el mapa."
          >
            <div>
              <Button type="button" variant="outline" onClick={() => setConfirmPublish(true)}>
                Crear boletos del mapa
              </Button>
            </div>
          </Section>
        </section>
      ) : null}

      <section id="duplicar" className={moduleStyles.settingsSection}>
        <DuplicateEventPanel eventId={eventId} title={event.title} startsAt={String(event.startsAt)} />
      </section>

      <ConfirmActionModal
        open={confirmPublish}
        title="¿Crear los boletos del mapa?"
        description={`Se crea un boleto por cada asiento del mapa guardado de «${event.title}» y quedan listos para venderse.`}
        confirmLabel="Crear boletos"
        busy={publishMutation.isPending}
        onClose={() => setConfirmPublish(false)}
        onConfirm={() => void handlePublish()}
      />
    </div>
  );
}
