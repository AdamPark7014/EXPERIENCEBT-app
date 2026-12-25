'use client';

import { useEffect, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Button, EmptyState, Skeleton, Tabs, type TabItem } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { useEventWorkspaceOptional } from '@/components/event-workspace/EventWorkspaceContext';
import { useEventHub, useInventoryMetrics, useSetEventPricing } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import { InventoryPanel } from '../InventoryPanel';
import { PricingPanel } from '../PricingPanel';
import { ScheduleTab } from '../ScheduleTab';
import { buildHubMetricsRange } from '../range';
import { HUB_TABS, HUB_TAB_LABELS, RETIRED_HUB_TABS, type HubTab } from '../tabs';
import { useHubTab } from '../use-hub-tab';
import styles from '../event-hub.module.scss';

const TAB_ITEMS: TabItem[] = HUB_TABS.map((id) => ({ id, label: HUB_TAB_LABELS[id] }));

/** Fechas, zonas y precios: lo que define qué se vende, cuándo y en cuánto. */
export default function EventHubPage() {
  const { eventId: eventIdParam } = useParams<{ eventId: string }>();
  const eventId = String(eventIdParam ?? '');
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get('tab') ?? '';
  const retiredTo = Object.hasOwn(RETIRED_HUB_TABS, requested) ? RETIRED_HUB_TABS[requested] : null;
  const [tab, setTab] = useHubTab();
  const toast = useToast();
  const session = useSession();
  const workspace = useEventWorkspaceOptional();

  useEffect(() => {
    if (retiredTo != null) router.replace(eventWorkspaceHref(eventId, retiredTo));
  }, [eventId, retiredTo, router]);

  const range = useMemo(() => buildHubMetricsRange(), []);
  const hubQuery = useEventHub(eventId);
  // El cliente dueño del evento, no el de quien mira: desde ExperienceBT salía «Todavía no hay zonas».
  const eventOrg = hubQuery.data?.event.organizationId ?? workspace?.event?.organization?.id ?? workspace?.event?.organizationId;
  const inventoryQuery = useInventoryMetrics({
    from: range.from,
    to: range.to,
    eventId,
    organizationId: eventOrg,
  }, { enabled: Boolean(eventOrg) || Boolean(hubQuery.data) });
  const setPricingMutation = useSetEventPricing(eventId);
  const hub = hubQuery.data;

  async function handleSaveDynamic(enabled: boolean, basePrice: number) {
    try {
      await setPricingMutation.mutateAsync({ basePrice, dynamicPricingEnabled: enabled });
      toast.success(enabled ? 'El precio sube conforme se llena' : 'El precio se queda fijo');
      void hubQuery.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar. Intenta de nuevo.');
      throw error;
    }
  }

  if (retiredTo != null || hubQuery.isPending) {
    return (
      <div className={styles.page} aria-busy="true">
        <Skeleton shape="rect" height={44} />
        <Skeleton shape="rect" height={260} delay={60} />
      </div>
    );
  }

  if (hubQuery.error || !hub) {
    return (
      <EmptyState
        title="No se pudo cargar el evento"
        description={
          hubQuery.error instanceof Error ? hubQuery.error.message : 'No existe o no tienes acceso.'
        }
        illustration="error"
        tone="danger"
        action={
          <Button type="button" variant="secondary" size="sm" onClick={() => void hubQuery.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  }

  return (
    <div className={styles.page}>
      <Tabs
        items={TAB_ITEMS}
        value={tab}
        onValueChange={(id) => setTab(id as HubTab)}
        label="Fechas y precios"
        fullWidth
      />

      {tab === 'schedule' ? (
        <div className={styles.tabPanel} role="tabpanel" aria-label={HUB_TAB_LABELS.schedule}>
          <ScheduleTab
            eventId={eventId}
            onChanged={() => void hubQuery.refetch()}
            canWrite={session.can('event:write')}
          />
        </div>
      ) : null}

      {tab === 'inventory' ? (
        <InventoryPanel
          eventId={eventId}
          hub={hub}
          inventoryMetrics={inventoryQuery.data}
          inventoryLoading={inventoryQuery.isPending}
          inventoryError={inventoryQuery.error instanceof Error ? inventoryQuery.error.message : null}
          canManageVenue={session.can('venue:manage')}
        />
      ) : null}

      {tab === 'pricing' ? (
        <PricingPanel
          hub={hub}
          canWritePrice={session.can('price:write')}
          dynamicSaving={setPricingMutation.isPending}
          onSaved={() => void hubQuery.refetch()}
          onSaveDynamic={handleSaveDynamic}
        />
      ) : null}
    </div>
  );
}
