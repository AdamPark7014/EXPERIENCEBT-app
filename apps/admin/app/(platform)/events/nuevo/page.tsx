'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Button,
  EmptyState,
  Input,
  PageHeader,
  ProgressSteps,
} from '@boletera/ui';
import { createScheduledEvent } from '@/lib/scheduling-api';
import { useVenues } from '@/lib/queries';
import { useToast } from '@/components/Toast/ToastProvider';
import styles from './nuevo.module.scss';

const STEPS = [
  { id: 'datos', label: 'Datos', description: 'Nombre y venue' },
  { id: 'horario', label: 'Horario', description: 'Fecha y cupo' },
  { id: 'revisar', label: 'Revisar', description: 'Confirmar y crear' },
] as const;

type StepId = (typeof STEPS)[number]['id'];

function toLocalInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultStartLocal() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(20, 0, 0, 0);
  return toLocalInputValue(d);
}

export default function NuevoEventoPage() {
  const router = useRouter();
  const toast = useToast();
  const venuesQuery = useVenues();
  const venues = venuesQuery.data ?? [];

  const [step, setStep] = useState<StepId>('datos');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [venueId, setVenueId] = useState('');
  const [startLocal, setStartLocal] = useState(defaultStartLocal);
  const [capacity, setCapacity] = useState('100');
  const [basePrice, setBasePrice] = useState('250');
  const [durationMinutes, setDurationMinutes] = useState('90');
  const [publish, setPublish] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedVenue = useMemo(
    () => venues.find((v) => v.id === venueId) ?? null,
    [venues, venueId],
  );

  const capacityNum = Number(capacity);
  const priceNum = Number(basePrice);
  const durationNum = Number(durationMinutes);

  const datosOk = title.trim().length >= 3 && Boolean(venueId);
  const horarioOk =
    Boolean(startLocal) &&
    Number.isFinite(capacityNum) &&
    capacityNum > 0 &&
    Number.isFinite(priceNum) &&
    priceNum >= 0 &&
    Number.isFinite(durationNum) &&
    durationNum > 0;

  function goNext() {
    if (step === 'datos' && datosOk) setStep('horario');
    else if (step === 'horario' && horarioOk) setStep('revisar');
  }

  function goBack() {
    if (step === 'horario') setStep('datos');
    else if (step === 'revisar') setStep('horario');
    else router.push('/events');
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!datosOk || !horarioOk || saving) return;
    setSaving(true);
    try {
      const created = await createScheduledEvent({
        title: title.trim(),
        description: description.trim() || undefined,
        venueId,
        startLocal,
        template: {
          capacity: capacityNum,
          basePrice: priceNum,
          durationMinutes: durationNum,
          currency: 'MXN',
          zoneName: 'General',
        },
        publish,
      });
      toast.success(publish ? 'Evento creado y publicado' : 'Borrador de evento creado');
      router.push(`/events/${created.event.id}/hub?tab=schedule`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear el evento');
      setSaving(false);
    }
  }

  if (venuesQuery.isError) {
    return (
      <div className={styles.page}>
        <PageHeader
          eyebrow="Portafolio · Nuevo"
          title="Crear evento"
          description="Define datos, horario y cupo en tres pasos."
          breadcrumbs={[
            { label: 'Panel', href: '/dashboard' },
            { label: 'Eventos', href: '/events' },
            { label: 'Nuevo' },
          ]}
        />
        <EmptyState
          title="No se pudieron cargar los venues"
          description="Sin venues no se puede programar una función. Revisa la conexión o crea un venue primero."
          illustration="error"
          tone="danger"
          action={
            <Button type="button" variant="primary" size="sm" onClick={() => venuesQuery.refetch()}>
              Reintentar
            </Button>
          }
          secondaryAction={
            <Button type="button" variant="secondary" size="sm" onClick={() => router.push('/events')}>
              Volver a eventos
            </Button>
          }
        />
      </div>
    );
  }

  if (!venuesQuery.isLoading && venues.length === 0) {
    return (
      <div className={styles.page}>
        <PageHeader
          eyebrow="Portafolio · Nuevo"
          title="Crear evento"
          description="Define datos, horario y cupo en tres pasos."
          breadcrumbs={[
            { label: 'Panel', href: '/dashboard' },
            { label: 'Eventos', href: '/events' },
            { label: 'Nuevo' },
          ]}
        />
        <EmptyState
          title="Primero necesitas un venue"
          description="El evento se ancla a un espacio con capacidad. Crea o importa un venue y vuelve aquí."
          illustration="seats"
          action={
            <Button type="button" variant="primary" size="sm" onClick={() => router.push('/events')}>
              Ir al portafolio
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Portafolio · Nuevo"
        title="Crear evento"
        description="Un job por paso: datos → horario → confirmar."
        breadcrumbs={[
          { label: 'Panel', href: '/dashboard' },
          { label: 'Eventos', href: '/events' },
          { label: 'Nuevo' },
        ]}
        actions={
          <Button type="button" variant="ghost" size="sm" onClick={() => router.push('/events')}>
            Cancelar
          </Button>
        }
      />

      <ProgressSteps steps={STEPS} currentId={step} label="Pasos para crear evento" />

      <form className={styles.form} onSubmit={onSubmit}>
        {step === 'datos' ? (
          <section className={styles.panel} aria-labelledby="step-datos">
            <h2 id="step-datos">1 · Datos del evento</h2>
            <p className={styles.lead}>Nombre visible en taquilla y en la web de compra.</p>
            <div className={styles.fields}>
              <Input
                label="Título"
                requiredMark
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Casa del Terror — temporada"
                autoFocus
              />
              <label className={styles.field}>
                <span className={styles.label}>
                  Venue <span className={styles.req}>*</span>
                </span>
                <select
                  className={styles.select}
                  value={venueId}
                  onChange={(e) => setVenueId(e.target.value)}
                  required
                  disabled={venuesQuery.isLoading}
                >
                  <option value="">
                    {venuesQuery.isLoading ? 'Cargando venues…' : 'Selecciona un venue'}
                  </option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                      {v.city ? ` · ${v.city}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Descripción (opcional)</span>
                <textarea
                  className={styles.textarea}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Lo que el comprador debe saber antes de elegir horario."
                />
              </label>
            </div>
          </section>
        ) : null}

        {step === 'horario' ? (
          <section className={styles.panel} aria-labelledby="step-horario">
            <h2 id="step-horario">2 · Horario y cupo</h2>
            <p className={styles.lead}>
              Función en {selectedVenue?.name ?? 'el venue'}. Luego puedes afinar fases en Programación.
            </p>
            <div className={styles.fields}>
              <Input
                label="Inicio"
                type="datetime-local"
                requiredMark
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
              <div className={styles.row}>
                <Input
                  label="Cupo"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  requiredMark
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
                <Input
                  label="Precio base (MXN)"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="1"
                  requiredMark
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                />
                <Input
                  label="Duración (min)"
                  type="number"
                  inputMode="numeric"
                  min={15}
                  requiredMark
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>
            </div>
          </section>
        ) : null}

        {step === 'revisar' ? (
          <section className={styles.panel} aria-labelledby="step-revisar">
            <h2 id="step-revisar">3 · Revisar y crear</h2>
            <p className={styles.lead}>Confirma antes de guardar. Podrás editar horario después.</p>
            <dl className={styles.summary}>
              <div>
                <dt>Título</dt>
                <dd>{title.trim()}</dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>{selectedVenue?.name ?? '—'}</dd>
              </div>
              <div>
                <dt>Inicio</dt>
                <dd>
                  {startLocal
                    ? new Date(startLocal).toLocaleString('es-MX', {
                        dateStyle: 'full',
                        timeStyle: 'short',
                      })
                    : '—'}
                </dd>
              </div>
              <div>
                <dt>Cupo · precio</dt>
                <dd>
                  {capacityNum.toLocaleString('es-MX')} · $
                  {priceNum.toLocaleString('es-MX', { minimumFractionDigits: 0 })} MXN
                </dd>
              </div>
              <div>
                <dt>Duración</dt>
                <dd>{durationNum} min</dd>
              </div>
            </dl>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={publish}
                onChange={(e) => setPublish(e.target.checked)}
              />
              <span>Publicar al crear (si no, queda borrador)</span>
            </label>
          </section>
        ) : null}

        <div className={styles.footer}>
          <Button type="button" variant="secondary" size="md" onClick={goBack}>
            {step === 'datos' ? 'Volver' : 'Atrás'}
          </Button>
          {step !== 'revisar' ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={step === 'datos' ? !datosOk : !horarioOk}
              onClick={goNext}
            >
              Continuar
            </Button>
          ) : (
            <Button type="submit" variant="primary" size="md" loading={saving} loadingLabel="Creando…">
              {publish ? 'Crear y publicar' : 'Crear borrador'}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
