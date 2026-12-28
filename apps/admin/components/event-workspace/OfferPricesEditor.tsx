'use client';

import { useState } from 'react';
import { Button } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useUpdateOffer } from '@/lib/queries/events';
import { useSession } from '@/lib/use-session';
import moduleStyles from './modules/modules.module.scss';

type OfferRow = {
  id: string;
  name: string;
  zone: string;
  basePrice: unknown;
  cashPrice?: unknown;
  totalQuantity: number;
  soldQuantity: number;
  isAvailable: boolean;
};
type Field = 'card' | 'cash' | 'quantity';

const FIELD_LABEL: Record<Field, string> = {
  card: 'Precio con tarjeta',
  cash: 'Precio en efectivo',
  quantity: 'Cuántos boletos hay',
};

export const pesos = (n: number) => `$${n.toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;
/** «1,250.50» → 1250.5; vacío → null; lo que no sea un precio → NaN. */
export function parsePrice(raw: string): number | null {
  const text = raw.replace(/[$,\s]/g, '');
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : NaN;
}
/** «1,500» → 1500; lo que no sea un entero mayor a 0 → null. */
export function parseQuantity(raw: string): number | null {
  const n = Number(raw.replace(/[,\s]/g, ''));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Precio y cupo de cada tipo de boleto, editables donde se ven. El precio normal es el de tarjeta y venta en línea;
 * el de efectivo solo aplica en taquilla y, vacío, cobra el normal. Con mapa de asientos el cupo son las butacas.
 */
export function OfferPricesEditor({
  eventId,
  offers,
  seated = false,
  draft = false,
  onSaved,
}: {
  eventId: string;
  offers: OfferRow[];
  seated?: boolean;
  /** En borrador nada se vende todavía: no hay qué pausar. */
  draft?: boolean;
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
    if (field === 'quantity') return String(offer.totalQuantity);
    const value = field === 'card' ? (offer.basePrice ?? 0) : offer.cashPrice;
    return value == null ? '' : String(Number(value));
  };
  const paused = (offer: OfferRow) => !draft && !offer.isAvailable;
  const shown = (offer: OfferRow, field: Field) => edits[offer.id]?.[field] ?? saved(offer, field);
  const isDirty = (offer: OfferRow) =>
    (['card', 'cash', 'quantity'] as const).some((field) => shown(offer, field) !== saved(offer, field));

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
    const quantity = parseQuantity(shown(offer, 'quantity'));
    const newQuantity = shown(offer, 'quantity') !== saved(offer, 'quantity');
    if (newQuantity && quantity === null) {
      toast.error('Escribe cuántos boletos hay, en número entero.');
      return;
    }
    const priceChanged =
      shown(offer, 'card') !== saved(offer, 'card') || shown(offer, 'cash') !== saved(offer, 'cash');
    setSaving(offer.id);
    try {
      await update.mutateAsync({
        offerId: offer.id,
        ...(priceChanged ? { basePrice: card, cashPrice: cash } : {}),
        ...(newQuantity && quantity !== null ? { quantity } : {}),
      });
      const parts = [
        priceChanged
          ? cash === null || cash === card
            ? pesos(card)
            : `${pesos(card)} con tarjeta y ${pesos(cash)} en efectivo`
          : null,
        newQuantity && quantity !== null ? `${quantity.toLocaleString('es-MX')} boletos` : null,
      ].filter(Boolean);
      toast.success(`«${offer.name}» queda en ${parts.join(', ')}.`);
      setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== offer.id)));
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el precio');
    } finally {
      setSaving(null);
    }
  }

  async function setPaused(offer: OfferRow, paused: boolean) {
    setSaving(offer.id);
    try {
      await update.mutateAsync({ offerId: offer.id, isAvailable: !paused });
      toast.success(paused ? `«${offer.name}» ya no se vende hasta que lo reanudes.` : `«${offer.name}» se vende otra vez.`);
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar la venta');
    } finally {
      setSaving(null);
    }
  }

  const input = (offer: OfferRow, field: Field) => (
    <input
      type="number"
      inputMode={field === 'quantity' ? 'numeric' : 'decimal'}
      min={field === 'quantity' ? 1 : 0.01}
      step={field === 'quantity' ? 1 : 'any'}
      value={shown(offer, field)}
      placeholder={field === 'cash' ? 'Igual' : undefined}
      aria-label={`${FIELD_LABEL[field]} de ${offer.name}`}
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
            <th scope="col">Boleto</th>
            <th scope="col">Tarjeta y en línea</th>
            <th scope="col">Efectivo en taquilla</th>
            <th scope="col">Cuántos hay</th>
            <th scope="col">Vendidos</th>
            {canEdit ? <th scope="col">Cambios</th> : null}
          </tr>
        </thead>
        <tbody>
          {offers.map((offer) => {
            const dirty = isDirty(offer);
            return (
              <tr key={offer.id}>
                <td className={moduleStyles.priceZone}>
                  {offer.name}
                  {paused(offer) ? <span className={moduleStyles.pricePaused}>En pausa</span> : null}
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
                <td>
                  <span className={moduleStyles.priceLabel}>Cuántos hay</span>
                  {canEdit && !seated ? input(offer, 'quantity') : offer.totalQuantity.toLocaleString('es-MX')}
                </td>
                <td>
                  <span className={moduleStyles.priceLabel}>Vendidos</span>
                  {offer.soldQuantity.toLocaleString('es-MX')}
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
                    {draft ? null : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={saving === offer.id}
                        onClick={() => void setPaused(offer, offer.isAvailable)}
                      >
                        {offer.isAvailable ? 'Pausar venta' : 'Reanudar venta'}
                      </Button>
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={moduleStyles.priceNote}>
        Precios por boleto en pesos. El de efectivo es opcional: vacío, se cobra el mismo que con tarjeta. Al guardar
        cambia en la página, la app y la taquilla.{seated ? ' Cuántos hay lo decide el mapa de asientos.' : ''}
      </p>
    </>
  );
}
