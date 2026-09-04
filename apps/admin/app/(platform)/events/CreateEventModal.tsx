'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  EVENT_TEMPLATES,
  getEventTemplate,
  type EventTemplateId,
} from '@boletera/shared';
import { Button, Input, Modal } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useCreateEvent } from '@/lib/queries/events';
import { useVenues } from '@/lib/queries/venues';
import styles from './events.module.scss';

type Props = {
  open: boolean;
  onClose: () => void;
};

export function CreateEventModal({ open, onClose }: Props) {
  const toast = useToast();
  const router = useRouter();
  const venuesQuery = useVenues();
  const createEvent = useCreateEvent();

  const venues = venuesQuery.data ?? [];
  const [template, setTemplate] = useState<EventTemplateId>('haunt_slots');
  const pack = useMemo(() => getEventTemplate(template), [template]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [venueId, setVenueId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [capacity, setCapacity] = useState(String(pack.suggestedCapacity));
  const [basePrice, setBasePrice] = useState(String(pack.suggestedBasePrice));

  function onPickTemplate(id: EventTemplateId) {
    const next = getEventTemplate(id);
    setTemplate(id);
    setCapacity(String(next.suggestedCapacity));
    setBasePrice(String(next.suggestedBasePrice));
    if (!title.trim()) setTitle(next.eventTitle);
    if (!description.trim()) setDescription(next.eventDescription);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!venueId) {
      toast.error('Elige una sede');
      return;
    }
    if (!startDate) {
      toast.error('Indica fecha/hora de inicio');
      return;
    }
    const cap = Number(capacity);
    const price = Number(basePrice);
    if (!Number.isFinite(cap) || cap < 1) {
      toast.error('Capacidad inválida');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      toast.error('Precio inválido');
      return;
    }

    try {
      const created = await createEvent.mutateAsync({
        title: title.trim() || pack.eventTitle,
        description: description.trim() || pack.eventDescription,
        type: pack.eventKind === 'series' ? 'series' : 'single',
        startDate,
        venueId,
        capacity: cap,
        basePrice: price,
        eventTemplate: template,
      });
      toast.success(`Evento ${created.title} creado`);
      onClose();
      router.push(`/events/${created.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear el evento');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo evento"
      description="Elige plantilla de copy (haunt por turnos o concierto) y completa lo básico."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={createEvent.isPending}
            loadingLabel="Creando…"
            onClick={() => {
              const form = document.getElementById('create-event-form') as HTMLFormElement | null;
              form?.requestSubmit();
            }}
          >
            Crear evento
          </Button>
        </>
      }
    >
      <form id="create-event-form" className={styles.createForm} onSubmit={(e) => void onSubmit(e)}>
        <fieldset className={styles.createTemplates}>
          <legend>Plantilla</legend>
          <div className={styles.createTemplateGrid}>
            {EVENT_TEMPLATES.map((item) => (
              <label
                key={item.id}
                className={
                  template === item.id
                    ? styles.createTemplateActive
                    : styles.createTemplateCard
                }
              >
                <input
                  type="radio"
                  name="eventTemplate"
                  value={item.id}
                  checked={template === item.id}
                  onChange={() => onPickTemplate(item.id)}
                />
                <strong>{item.label}</strong>
                <span>{item.blurb}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <Input
          label="Título"
          requiredMark
          required
          value={title || pack.eventTitle}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label className={styles.createTextarea}>
          <span>Descripción</span>
          <textarea
            rows={3}
            value={description || pack.eventDescription}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className={styles.createSelect}>
          <span>Sede</span>
          <select
            required
            value={venueId}
            onChange={(e) => setVenueId(e.target.value)}
            disabled={venuesQuery.isPending}
          >
            <option value="">Selecciona una sede</option>
            {venues.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
                {venue.city ? ` · ${venue.city}` : ''}
              </option>
            ))}
          </select>
        </label>
        <Input
          label="Inicio"
          type="datetime-local"
          requiredMark
          required
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
        <div className={styles.createRow}>
          <Input
            label="Capacidad"
            type="number"
            min={1}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
          <Input
            label="Precio base (MXN)"
            type="number"
            min={0}
            step="1"
            value={basePrice}
            onChange={(e) => setBasePrice(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
