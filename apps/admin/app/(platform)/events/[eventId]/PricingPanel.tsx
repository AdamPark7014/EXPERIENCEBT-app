'use client';

import { useEffect, useState } from 'react';
import {
  Card,
  CardHeader,
  EmptyState,
} from '@boletera/ui';
import { OfferPricesEditor } from '@/components/event-workspace/OfferPricesEditor';
import type { EventHub } from '@/lib/platform-api';
import styles from './event-hub.module.scss';

type Props = {
  hub: EventHub;
  canWritePrice: boolean;
  dynamicSaving: boolean;
  onSaved: () => void;
  onSaveDynamic: (enabled: boolean, basePrice: number) => Promise<void>;
};

export function PricingPanel({
  hub,
  canWritePrice,
  dynamicSaving,
  onSaved,
  onSaveDynamic,
}: Props) {
  const offers = hub.event.offers ?? [];
  const [dynamicPricing, setDynamicPricing] = useState(false);

  useEffect(() => {
    setDynamicPricing(Boolean((hub.event as { enableDynamic?: boolean }).enableDynamic));
  }, [hub.event]);

  return (
    <div
      className={styles.tabPanel}
      role="tabpanel"
      aria-label="Precios"
    >
      <Card variant="outline" padding="md">
        <CardHeader as="h2" title="Precio por zona" />
        {offers.length === 0 ? (
          <EmptyState
            title="Todavía no hay zonas con precio"
            description="Aparecen aquí en cuanto el evento tenga boletos."
            illustration="inbox"
            size="sm"
          />
        ) : (
          <div className={styles.tableWrap} role="region" aria-label="Precio por zona">
            <OfferPricesEditor eventId={hub.event.id} offers={offers} onSaved={onSaved} />
          </div>
        )}
      </Card>

      {canWritePrice ? (
        <Card variant="outline" padding="md">
          {/* Un interruptor que guarda al tocarlo: antes había que marcar y además apretar «Guardar reglas». */}
          <label className={styles.switchRow}>
            <span>
              <strong>Subir el precio conforme se llena</strong>
              <small>Entre más boletos se venden, más cuestan los que quedan. Apagado, el precio no cambia.</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={dynamicPricing}
              disabled={dynamicSaving}
              onChange={(event) => {
                const next = event.target.checked;
                setDynamicPricing(next);
                onSaveDynamic(next, Number(offers[0]?.basePrice ?? 100)).catch(() => setDynamicPricing(!next));
              }}
            />
          </label>
        </Card>
      ) : null}
    </div>
  );
}
