'use client';

import { useState } from 'react';
import { Button } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useUpdateOffer } from '@/lib/queries/events';
import { useSession } from '@/lib/use-session';
import moduleStyles from './modules/modules.module.scss';

type OfferRow = { id: string; name: string; zone: string; basePrice: unknown };

/**
 * Precio de cada zona, editable donde se ve (Configuración → Ventas). Antes aquí solo se leía y el
 * editor vivía en una pantalla fuera del menú, así que no había forma de cambiar el precio.
 */
export function OfferPricesEditor({
  eventId,
  offers,
  onSaved,
}: {
  eventId: string;
  offers: OfferRow[];
  onSaved?: () => void;
}) {
  const toast = useToast();
  const { can } = useSession();
  const canEdit = can('price:write') || can('event:write');
  const update = useUpdateOffer(eventId);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  async function save(offer: OfferRow) {
    const raw = (edits[offer.id] ?? '').replace(/[$,\s]/g, '');
    const price = Number(raw);
    if (!raw || !Number.isFinite(price) || price <= 0) {
      toast.error('Escribe un precio mayor a 0.');
      return;
    }
    setSaving(offer.id);
    try {
      await update.mutateAsync({ offerId: offer.id, basePrice: Math.round(price * 100) / 100 });
      toast.success(`«${offer.name}» queda en $${price.toLocaleString('es-MX')}.`);
      setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== offer.id)));
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el precio');
    } finally {
      setSaving(null);
    }
  }

  return (
    <table className={moduleStyles.tableDense}>
      <thead>
        <tr>
          <th>Zona</th>
          <th>Precio por boleto (MXN)</th>
          {canEdit ? <th aria-label="Guardar" /> : null}
        </tr>
      </thead>
      <tbody>
        {offers.map((offer) => {
          const current = String(Number(offer.basePrice ?? 0));
          const value = edits[offer.id] ?? current;
          const dirty = edits[offer.id] !== undefined && edits[offer.id] !== current;
          return (
            <tr key={offer.id}>
              <td>
                {offer.name}
                {offer.zone && offer.zone !== offer.name ? (
                  <span className={moduleStyles.muted}> · {offer.zone}</span>
                ) : null}
              </td>
              <td>
                {canEdit ? (
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0.01}
                    step="any"
                    value={value}
                    aria-label={`Precio de ${offer.name}`}
                    onChange={(e) => setEdits((prev) => ({ ...prev, [offer.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && dirty) void save(offer);
                    }}
                    style={{ width: '8.5rem', minHeight: 36 }}
                  />
                ) : (
                  `$${Number(offer.basePrice ?? 0).toLocaleString('es-MX')}`
                )}
              </td>
              {canEdit ? (
                <td>
                  <Button
                    type="button"
                    size="sm"
                    variant={dirty ? 'primary' : 'ghost'}
                    disabled={!dirty || saving === offer.id}
                    onClick={() => void save(offer)}
                  >
                    {saving === offer.id ? 'Guardando…' : 'Guardar'}
                  </Button>
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
