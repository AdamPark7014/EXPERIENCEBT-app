'use client';

import { useState } from 'react';
import { Button } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useUpdateOffer } from '@/lib/queries/events';
import { useSession } from '@/lib/use-session';
import moduleStyles from './modules/modules.module.scss';

type OfferRow = { id: string; name: string; zone: string; basePrice: unknown; cashPrice?: unknown };
type Field = 'card' | 'cash';

const pesos = (n: number) => `$${n.toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;
/** «1,250.50» → 1250.5; vacío → null; lo que no sea un precio → NaN. */
function parsePrice(raw: string): number | null {
  const text = raw.replace(/[$,\s]/g, '');
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : NaN;
}

/**
 * Precio de cada zona, editable donde se ve (Configuración → Ventas y el centro de mando). El precio normal es el de
 * tarjeta y venta en línea; el de efectivo solo aplica en taquilla y, vacío, cobra el normal.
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
  // El API pide los dos permisos para guardar un precio.
  const canEdit = can('price:write') && can('event:write');
  const update = useUpdateOffer(eventId);
  const [edits, setEdits] = useState<Record<string, Partial<Record<Field, string>>>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const saved = (offer: OfferRow, field: Field) => {
    const value = field === 'card' ? (offer.basePrice ?? 0) : offer.cashPrice;
    return value == null ? '' : String(Number(value));
  };
  const shown = (offer: OfferRow, field: Field) => edits[offer.id]?.[field] ?? saved(offer, field);
  const isDirty = (offer: OfferRow) =>
    shown(offer, 'card') !== saved(offer, 'card') || shown(offer, 'cash') !== saved(offer, 'cash');

  async function save(offer: OfferRow) {
    const card = parsePrice(shown(offer, 'card'));
    const cash = parsePrice(shown(offer, 'cash'));
    if (card === null || Number.isNaN(card)) {
      toast.error('Escribe un precio de tarjeta mayor a 0.');
      return;
    }
    if (Number.isNaN(cash)) {
      toast.error('Escribe un precio en efectivo mayor a 0, o déjalo vacío para cobrar lo mismo.');
      return;
    }
    setSaving(offer.id);
    try {
      await update.mutateAsync({ offerId: offer.id, basePrice: card, cashPrice: cash });
      toast.success(
        cash === null || cash === card
          ? `«${offer.name}» queda en ${pesos(card)}.`
          : `«${offer.name}» queda en ${pesos(card)} con tarjeta y ${pesos(cash)} en efectivo.`,
      );
      setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== offer.id)));
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el precio');
    } finally {
      setSaving(null);
    }
  }

  const input = (offer: OfferRow, field: Field) => (
    <input
      type="number"
      inputMode="decimal"
      min={0.01}
      step="any"
      value={shown(offer, field)}
      placeholder={field === 'cash' ? 'Igual' : undefined}
      aria-label={field === 'card' ? `Precio con tarjeta de ${offer.name}` : `Precio en efectivo de ${offer.name}`}
      onChange={(e) => {
        const value = e.target.value;
        setEdits((prev) => ({ ...prev, [offer.id]: { ...prev[offer.id], [field]: value } }));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && isDirty(offer)) void save(offer);
      }}
    />
  );

  return (
    <>
      <table className={`${moduleStyles.tableDense} ${moduleStyles.priceTable}`}>
        <thead>
          <tr>
            <th scope="col">Zona</th>
            <th scope="col">Tarjeta y en línea</th>
            <th scope="col">Efectivo en taquilla</th>
            {canEdit ? <th aria-label="Guardar" /> : null}
          </tr>
        </thead>
        <tbody>
          {offers.map((offer) => {
            const dirty = isDirty(offer);
            return (
              <tr key={offer.id}>
                <td className={moduleStyles.priceZone}>
                  {offer.name}
                  {offer.zone && offer.zone !== offer.name ? (
                    <span className={moduleStyles.muted}> · {offer.zone}</span>
                  ) : null}
                </td>
                <td>
                  <span className={moduleStyles.priceLabel}>Tarjeta y en línea</span>
                  {canEdit ? input(offer, 'card') : pesos(Number(offer.basePrice ?? 0))}
                </td>
                <td>
                  <span className={moduleStyles.priceLabel}>Efectivo en taquilla</span>
                  {canEdit
                    ? input(offer, 'cash')
                    : offer.cashPrice == null
                      ? 'Igual'
                      : pesos(Number(offer.cashPrice))}
                </td>
                {canEdit ? (
                  <td className={moduleStyles.priceSave}>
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
      <p className={moduleStyles.priceNote}>
        Precios por boleto en pesos. El de efectivo es opcional: vacío, se cobra el mismo que con tarjeta. Al guardar
        cambia en la página, la app y la taquilla.
      </p>
    </>
  );
}
