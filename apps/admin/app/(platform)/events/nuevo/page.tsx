'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Button,
  EmptyState,
  Input,
  PageHeader,
  ProgressSteps,
} from '@boletera/ui';
import { createScheduledEvent } from '@/lib/scheduling-api';
import { ArteConIa } from '@/components/ai-studio/ArteConIa';
import { useArteIa, type Interpretacion } from '@/components/ai-studio/use-arte-ia';
import { http, HttpError } from '@/lib/http';
import { useSession } from '@/lib/use-session';
import { useVenues } from '@/lib/queries';
import { useAiStudioStatus } from '@/lib/queries/ai-studio';
import { useToast } from '@/components/Toast/ToastProvider';
import styles from './nuevo.module.scss';

const STEPS = [
  { id: 'datos', label: 'Datos', description: 'Nombre y recinto' },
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

/** Suma minutos a una fecha local de formulario, sin pasar por la zona de la computadora. */
function addMinutes(local: string, minutes: number) {
  const at = Date.parse(`${local}Z`);
  return Number.isNaN(at) ? local : new Date(at + minutes * 60_000).toISOString().slice(0, 16);
}

function minutesBetween(start: string, end: string) {
  return Math.round((Date.parse(`${end}Z`) - Date.parse(`${start}Z`)) / 60_000);
}

function lengthLabel(minutes: number) {
  if (minutes >= 24 * 60) return `${Math.ceil(minutes / (24 * 60))} días`;
  const h = Math.floor(minutes / 60);
  return [h && `${h} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

function whenLabel(local: string) {
  return new Date(`${local}Z`).toLocaleString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
  });
}

type TicketRow = { name: string; price: string; quantity: string };

export default function NuevoEventoPage() {
  const router = useRouter();
  const toast = useToast();
  const { can, status } = useSession();
  const venuesQuery = useVenues();
  const venues = venuesQuery.data ?? [];

  const [step, setStep] = useState<StepId>('datos');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [venueId, setVenueId] = useState('');
  const [startLocal, setStartLocal] = useState(defaultStartLocal);
  const [capacity, setCapacity] = useState('');
  const [basePrice, setBasePrice] = useState('');
  /** Con más de un tipo de boleto el primero también lleva nombre. */
  const [firstName, setFirstName] = useState('General');
  const [extras, setExtras] = useState<TicketRow[]>([]);
  const [endLocal, setEndLocal] = useState(() => addMinutes(defaultStartLocal(), 120));
  const [publish, setPublish] = useState(false);
  const [saving, setSaving] = useState(false);
  /** El recinto ya está ocupado: se dice con qué y la persona decide (en una feria hay varios eventos a la vez). */
  const [clash, setClash] = useState<string | null>(null);

  // El arte llena lo que siga vacío; el horario y el precio se comparan con lo que traía el formulario.
  const aiReady = Boolean(useAiStudioStatus().data?.ai.configured);
  const inicial = useRef({ startLocal, endLocal, basePrice });
  const deshacer = useRef<(() => void) | null>(null);
  const [llenado, setLlenado] = useState<string[]>([]);
  const arte = useArteIa({ nombre: title, marca: false, alLeer: aplicarArte });

  function aplicarArte(r: Interpretacion) {
    const e = r.lectura?.evento;
    if (!e) return;
    const antes = { title, description, venueId, startLocal, endLocal, basePrice, capacity, firstName, extras };
    const dicho: string[] = [];
    if (e.title && !title.trim()) {
      setTitle(e.title);
      dicho.push('título');
    }
    if (e.description && !description.trim()) {
      setDescription(e.description);
      dicho.push('descripción');
    }
    const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const sede = e.venueName ? venues.find((v) => limpio(v.name) === limpio(e.venueName)) : undefined;
    if (sede && !venueId) {
      changeVenue(sede.id);
      dicho.push('recinto');
    }
    if (e.date && startLocal === inicial.current.startLocal) {
      const inicio = `${e.date}T${e.showtimes[0] ?? '20:00'}`;
      setStartLocal(inicio);
      if (endLocal === inicial.current.endLocal) setEndLocal(addMinutes(inicio, e.durationMinutes ?? 120));
      dicho.push(e.showtimes.length ? 'día y hora' : 'día');
    }
    if (e.tickets.length && basePrice === inicial.current.basePrice) {
      const [primero, ...otros] = e.tickets;
      setBasePrice(String(primero!.price));
      if (otros.length) {
        setFirstName(primero!.name || 'General');
        setExtras(otros.map((t) => ({ name: t.name, price: String(t.price), quantity: '' })));
      }
      dicho.push(otros.length ? 'tipos de boleto' : 'precio');
    }
    if (e.durationMinutes && endLocal === inicial.current.endLocal) {
      if (!e.date) setEndLocal(addMinutes(startLocal, e.durationMinutes));
      dicho.push('duración');
    }
    if (!dicho.length) return;
    deshacer.current ??= () => {
      setTitle(antes.title);
      setDescription(antes.description);
      setVenueId(antes.venueId);
      setCapacity(antes.capacity);
      setStartLocal(antes.startLocal);
      setBasePrice(antes.basePrice);
      setFirstName(antes.firstName);
      setExtras(antes.extras);
      setEndLocal(antes.endLocal);
      setLlenado([]);
      deshacer.current = null;
    };
    setLlenado((previo) => [...new Set([...previo, ...dicho])]);
  }

  const selectedVenue = useMemo(
    () => venues.find((v) => v.id === venueId) ?? null,
    [venues, venueId],
  );

  const capacityNum = Number(capacity);
  const priceNum = Number(basePrice);
  const durationNum = minutesBetween(startLocal, endLocal);

  const mixed = extras.length > 0;
  const offers = [
    { name: mixed ? firstName.trim() : 'General', basePrice: priceNum, quantity: capacityNum },
    ...extras.map((r) => ({ name: r.name.trim(), basePrice: Number(r.price), quantity: Number(r.quantity) })),
  ];
  const totalTickets = offers.reduce((sum, o) => sum + (Number.isFinite(o.quantity) ? o.quantity : 0), 0);
  const names = offers.map((o) => o.name.toLowerCase());
  const repeated = mixed && names.some((n, i) => n && names.indexOf(n) !== i);
  const extrasOk =
    !repeated &&
    offers.every((o) => o.name && Number.isInteger(o.quantity) && o.quantity > 0) &&
    extras.every((r) => r.price !== '' && Number(r.price) >= 0);
  const setExtra = (i: number, patch: Partial<TicketRow>) =>
    setExtras((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const datosOk = title.trim().length >= 3 && Boolean(venueId);
  const horarioOk =
    Boolean(startLocal) &&
    Number.isFinite(capacityNum) &&
    capacityNum > 0 &&
    basePrice !== '' &&
    Number.isFinite(priceNum) &&
    priceNum >= 0 &&
    Number.isFinite(durationNum) &&
    durationNum > 0 &&
    extrasOk;

  function changeStart(value: string) {
    // Al mover el inicio, el final conserva lo que dura.
    if (value && durationNum > 0) setEndLocal(addMinutes(value, durationNum));
    setStartLocal(value);
  }

  function changeVenue(id: string) {
    const previous = selectedVenue?.totalCapacity;
    const next = venues.find((v) => v.id === id)?.totalCapacity;
    if (!capacity || capacity === String(previous)) setCapacity(next ? String(next) : '');
    setVenueId(id);
  }

  function goNext() {
    if (step === 'datos' && datosOk) setStep('horario');
    else if (step === 'horario' && horarioOk) setStep('revisar');
  }

  function goBack() {
    setClash(null);
    setStep(step === 'revisar' ? 'horario' : 'datos');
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
          capacity: totalTickets,
          basePrice: Math.min(...offers.map((o) => o.basePrice)),
          durationMinutes: durationNum,
          currency: 'MXN',
          zoneName: offers[0]!.name,
          offers: mixed ? offers : undefined,
        },
        publish,
        force: clash !== null,
      });
      if (arte.portada) {
        try {
          await http('/ai-studio/arte/evento', {
            method: 'POST',
            body: { eventIds: [created.event.id], dataUrl: arte.portada.dataUrl, tipo: arte.portada.tipo === 'cartel' ? 'cartel' : 'foto' },
          });
        } catch {
          toast.error('El evento sí se creó, pero su arte no se guardó.');
        }
      }
      toast.success(publish ? 'Evento creado y publicado' : 'Borrador de evento creado');
      router.push(`/events/${created.event.id}/hub?tab=schedule`);
    } catch (error) {
      if (error instanceof HttpError && error.status === 409 && clash === null) setClash(error.message);
      else toast.error(error instanceof Error ? error.message : 'No se pudo crear el evento');
      setSaving(false);
    }
  }

  if (status === 'authenticated' && !can('event:write')) {
    return (
      <div className={styles.page}>
        <EmptyState
          title="Los eventos los da de alta ExperienceBT"
          description="Escríbenos y lo dejamos listo en tu panel."
          illustration="inbox"
          action={
            <Button type="button" variant="primary" size="sm" onClick={() => router.push('/events')}>
              Volver a eventos
            </Button>
          }
        />
      </div>
    );
  }

  if (venuesQuery.isError && !venuesQuery.data) {
    return (
      <div className={styles.page}>
        <PageHeader bordered={false}
          title="Crear evento"
          description="Tres pasos: los datos, el horario y la revisión."
        />
        <EmptyState
          title="No se pudieron cargar los recintos"
          description="Sin recintos no se puede programar una función. Revisa la conexión o da de alta un recinto primero."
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
        <PageHeader bordered={false}
          title="Crear evento"
          description="Tres pasos: los datos, el horario y la revisión."
        />
        <EmptyState
          title="Primero necesitas un recinto"
          description="Cada evento se hace en un recinto con cupo. Da de alta uno y vuelve aquí."
          illustration="seats"
          action={
            <Button type="button" variant="primary" size="sm" onClick={() => router.push('/events')}>
              Volver a eventos
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Crear evento"
        description="Tres pasos: los datos, el horario y la revisión. Nada se publica hasta que lo confirmes."
        actions={
          <Button type="button" variant="ghost" size="sm" onClick={() => router.push('/events')}>
            Cancelar
          </Button>
        }
      />

      <ProgressSteps steps={STEPS} currentId={step} label="Pasos para crear evento" />

      <form className={styles.form} onSubmit={onSubmit}>
        {step === 'datos' ? (
          <ArteConIa
            arte={arte}
            titulo="Empieza con el arte del evento"
            ayuda={
              aiReady
                ? 'Sube el cartel o fotos. La IA llena los datos con lo que diga el arte.'
                : 'Sube el cartel o una foto. Queda como imagen del evento.'
            }
            llenado={llenado}
            onDeshacer={() => deshacer.current?.()}
            conIa={aiReady}
            disabled={saving}
          />
        ) : null}
        {step === 'datos' ? (
          <section className={styles.panel} aria-labelledby="step-datos">
            <h2 id="step-datos">Datos del evento</h2>
            <p className={styles.lead}>Así lo verán en la tienda y en taquilla.</p>
            <div className={styles.fields}>
              <Input
                label="Título"
                requiredMark
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Por ejemplo: Feria de Puebla 2027"
              />
              <label className={styles.field}>
                <span className={styles.label}>
                  Recinto <span className={styles.req}>*</span>
                </span>
                <select
                  className={styles.select}
                  value={venueId}
                  onChange={(e) => changeVenue(e.target.value)}
                  required
                  disabled={venuesQuery.isLoading}
                >
                  <option value="">
                    {venuesQuery.isLoading ? 'Cargando recintos…' : 'Elige un recinto'}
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
            <h2 id="step-horario">Horario y cupo</h2>
            <p className={styles.lead}>
              Función en {selectedVenue?.name ?? 'el recinto'}. Las preventas se agregan después, en Fechas y precios.
            </p>
            <div className={styles.fields}>
              <div className={styles.row}>
                <Input
                  label="Empieza"
                  type="datetime-local"
                  requiredMark
                  value={startLocal}
                  onChange={(e) => changeStart(e.target.value)}
                />
                <Input
                  label="Termina"
                  type="datetime-local"
                  requiredMark
                  min={startLocal}
                  value={endLocal}
                  onChange={(e) => setEndLocal(e.target.value)}
                  error={endLocal && durationNum <= 0 ? 'Tiene que terminar después de empezar.' : undefined}
                  hint={durationNum > 0 ? `Dura ${lengthLabel(durationNum)}` : undefined}
                />
              </div>
              <div className={mixed ? styles.ticketRow : styles.row}>
                {mixed ? (
                  <Input label="Tipo de boleto" requiredMark value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                ) : null}
                <Input
                  label="Boletos a la venta"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  requiredMark
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
                <Input
                  label="Precio del boleto"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  leading="$"
                  requiredMark
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                />
              </div>
              {extras.map((row, i) => (
                <div key={i} className={styles.ticketRow}>
                  <Input
                    label="Tipo de boleto"
                    requiredMark
                    placeholder="VIP, Niños…"
                    value={row.name}
                    onChange={(e) => setExtra(i, { name: e.target.value })}
                  />
                  <Input
                    label="Boletos a la venta"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    requiredMark
                    value={row.quantity}
                    onChange={(e) => setExtra(i, { quantity: e.target.value })}
                  />
                  <Input
                    label="Precio del boleto"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    leading="$"
                    requiredMark
                    value={row.price}
                    onChange={(e) => setExtra(i, { price: e.target.value })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Quitar ${row.name || 'este tipo de boleto'}`}
                    onClick={() => setExtras((rows) => rows.filter((_, j) => j !== i))}
                  >
                    Quitar
                  </Button>
                </div>
              ))}
              {repeated ? (
                <p role="alert" className={styles.clash}>
                  Hay dos boletos con el mismo nombre.
                </p>
              ) : null}
              <div className={styles.addTicket}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={extras.length >= 19}
                  onClick={() => setExtras((rows) => [...rows, { name: '', price: '', quantity: '' }])}
                >
                  Agregar otro tipo de boleto
                </Button>
                {mixed && selectedVenue?.totalCapacity && totalTickets > selectedVenue.totalCapacity ? (
                  <span>
                    Suman {totalTickets.toLocaleString('es-MX')}; el recinto es para{' '}
                    {selectedVenue.totalCapacity.toLocaleString('es-MX')}.
                  </span>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {step === 'revisar' ? (
          <section className={styles.panel} aria-labelledby="step-revisar">
            <h2 id="step-revisar">Revisar y crear</h2>
            <p className={styles.lead}>Todo se puede cambiar después.</p>
            <dl className={styles.summary}>
              <div>
                <dt>Título</dt>
                <dd>{title.trim()}</dd>
              </div>
              <div>
                <dt>Recinto</dt>
                <dd>{selectedVenue?.name ?? '—'}</dd>
              </div>
              <div>
                <dt>Empieza</dt>
                <dd>{whenLabel(startLocal)}</dd>
              </div>
              <div>
                <dt>Termina</dt>
                <dd>{whenLabel(endLocal)}</dd>
              </div>
              <div>
                <dt>Boletos</dt>
                <dd>{totalTickets.toLocaleString('es-MX')}</dd>
              </div>
              {offers.map((o) => (
                <div key={o.name}>
                  <dt>{mixed ? o.name : 'Precio'}</dt>
                  <dd>
                    {o.basePrice > 0 ? `$${o.basePrice.toLocaleString('es-MX')}` : 'Gratis'}
                    {mixed ? ` · ${o.quantity.toLocaleString('es-MX')} boletos` : ''}
                  </dd>
                </div>
              ))}
            </dl>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={publish}
                onChange={(e) => setPublish(e.target.checked)}
              />
              <span>Publicar al crear (si no, queda borrador)</span>
            </label>
            {clash ? (
              <p role="alert" className={styles.clash}>
                {clash}. Si los dos se hacen a la vez, puedes crearlo de todos modos; si no, regresa y cambia la fecha.
              </p>
            ) : null}
          </section>
        ) : null}

        <div className={styles.footer}>
          {step === 'datos' ? null : (
            <Button type="button" variant="secondary" size="md" onClick={goBack}>
              Atrás
            </Button>
          )}
          {/* Con `key`: sin ella React reusaba el botón, el mismo clic en «Continuar» enviaba el formulario y el evento
              se creaba sin pasar por la revisión. */}
          {step !== 'revisar' ? (
            <Button
              key="continuar"
              type="button"
              variant="primary"
              size="md"
              disabled={step === 'datos' ? !datosOk : !horarioOk}
              onClick={goNext}
            >
              Continuar
            </Button>
          ) : (
            <Button key="crear" type="submit" variant="primary" size="md" loading={saving} loadingLabel="Creando…">
              {clash ? 'Crear de todos modos' : publish ? 'Crear y publicar' : 'Crear borrador'}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
