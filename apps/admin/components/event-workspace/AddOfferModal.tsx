'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useCreateOffer } from '@/lib/queries/events';
import { parsePrice, parseQuantity } from './OfferPricesEditor';
import styles from './modules/modules.module.scss';

/** «VIP», «Niños»… nombre, precio y cuántos hay. */
export function AddOfferModal({
  eventId,
  draft,
  onClose,
  onSaved,
}: {
  eventId: string;
  draft: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const toast = useToast();
  const create = useCreateOffer(eventId);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cash, setCash] = useState('');
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const basePrice = parsePrice(price);
    const cashPrice = parsePrice(cash);
    const total = parseQuantity(quantity);
    if (!name.trim()) return setError('Escribe el nombre del boleto.');
    if (basePrice === null || Number.isNaN(basePrice)) return setError('Escribe un precio mayor a 0.');
    if (Number.isNaN(cashPrice)) return setError('El precio en efectivo debe ser mayor a 0, o quedar vacío.');
    if (total === null) return setError('Escribe cuántos boletos hay, en número entero.');
    setError(null);
    try {
      await create.mutateAsync({ name: name.trim(), basePrice, cashPrice, quantity: total });
      toast.success(draft ? `«${name.trim()}» agregado.` : `«${name.trim()}» ya está a la venta.`);
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo agregar el boleto.');
    }
  }

  return (
    <Modal
      open
      onClose={create.isPending ? () => undefined : onClose}
      title="Agregar tipo de boleto"
      size="md"
      dismissible={!create.isPending}
      footer={
        <div className={styles.offerActions}>
          <Button type="button" variant="ghost" disabled={create.isPending} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="add-offer" variant="primary" disabled={create.isPending}>
            {create.isPending ? 'Agregando…' : 'Agregar'}
          </Button>
        </div>
      }
    >
      <form id="add-offer" className={styles.offerForm} noValidate onSubmit={(e) => void submit(e)}>
        <Input
          label="Nombre"
          placeholder="VIP, Niños, Estudiantes…"
          autoComplete="off"
          maxLength={160}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label="Precio (tarjeta y en línea)"
          inputMode="decimal"
          autoComplete="off"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <Input
          label="En efectivo, si es distinto"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Igual"
          value={cash}
          onChange={(e) => setCash(e.target.value)}
        />
        <Input
          label="Cuántos hay"
          inputMode="numeric"
          autoComplete="off"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <p>
          {draft
            ? 'Se empieza a vender cuando publiques el evento y abra la venta.'
            : 'Aparece de inmediato en la página, la app y la taquilla.'}
        </p>
        {error ? <p role="alert">{error}</p> : null}
      </form>
    </Modal>
  );
}
