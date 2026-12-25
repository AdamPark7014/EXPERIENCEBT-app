'use client';

import { useEffect, useState } from 'react';
import {
  Button,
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
      id="hub-panel-pricing"
      aria-labelledby="hub-tab-pricing"
    >
      <Card variant="outline" padding="md">
        <CardHeader
          title="Pricing dinámico"
          description="Surge por ocupación cuando está habilitado"
        />
        {!canWritePrice ? (
          <EmptyState
            title="Sin permiso de precios"
            description="Necesitas el permiso price:write para modificar reglas y ofertas."
            illustration="error"
            tone="neutral"
            size="sm"
          />
        ) : (
          <div className={styles.cardBody}>
            <label className={styles.inlineCheck}>
              <input
                type="checkbox"
                checked={dynamicPricing}
                onChange={(event) => setDynamicPricing(event.target.checked)}
              />
              Pricing dinámico (surge por ocupación)
            </label>
            <div className={styles.actionsRow}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={dynamicSaving}
                onClick={() => {
                  const base = Number(offers[0]?.basePrice ?? 100);
                  void onSaveDynamic(dynamicPricing, base);
                }}
              >
                {dynamicSaving ? 'Guardando…' : 'Guardar reglas dinámicas'}
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card variant="outline" padding="md">
        <CardHeader title="Precio por zona" />
        {offers.length === 0 ? (
          <EmptyState
            title="Sin ofertas"
            description="Este evento aún no tiene ofertas de precio configuradas."
            illustration="inbox"
            size="sm"
          />
        ) : (
          <div className={styles.tableWrap} role="region" aria-label="Ofertas del evento">
            <OfferPricesEditor eventId={hub.event.id} offers={offers} onSaved={onSaved} />
          </div>
        )}
      </Card>
    </div>
  );
}
