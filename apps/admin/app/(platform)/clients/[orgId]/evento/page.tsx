'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Input, PageHeader } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import { usePlatformClient } from '@/lib/queries/platform-clients';
import styles from './evento.module.scss';

/**
 * Nuevo evento de un cliente (Adam, 13-12-2026: «Nuevo evento» regresaba al alta de cliente y el cliente quedaba
 * sin eventos). Una sola pantalla: qué, cuándo (con sus funciones), dónde y boletos. Queda en borrador; la página
 * de venta toma de aquí la fecha, las horas y el mapa.
 */

type Ticket = { name: string; price: string; quantity: string };
type Created = { venueId: string; events: { id: string; slug: string; startsAt: string; time: string }[] };

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'FAMILY', label: 'Familiar / infantil' },
  { value: 'MUSIC', label: 'Concierto' },
  { value: 'FESTIVAL', label: 'Feria o festival' },
  { value: 'THEATER', label: 'Teatro' },
  { value: 'STANDUP', label: 'Comedia' },
  { value: 'SPORTS', label: 'Deportes' },
  { value: 'WORKSHOP', label: 'Taller o cata' },
  { value: 'CONFERENCE', label: 'Conferencia' },
  { value: 'OTHER', label: 'Otro' },
];

const MAPS = /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.app\.goo\.gl|maps\.google\.|goo\.gl\/maps)/i;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo crear el evento.';
}

function timeLabel(t: string): string {
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return t;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

export default function NewClientEventPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const client = usePlatformClient(orgId);
  const clientName = client.data?.organization.name ?? 'el cliente';

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('FAMILY');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [times, setTimes] = useState<string[]>(['']);
  const [duration, setDuration] = useState('60');
  const [mapsUrl, setMapsUrl] = useState('');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Puebla');
  const [state, setState] = useState('Puebla');
  const [tickets, setTickets] = useState<Ticket[]>([{ name: 'General', price: '', quantity: '' }]);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  const cleanTimes = useMemo(() => [...new Set(times.filter(Boolean))].sort(), [times]);
  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (title.trim().length < 2) e.title = 'Escribe el nombre del evento.';
    if (!date) e.date = 'Elige el día.';
    else if (new Date(`${date}T23:59:00-06:00`).getTime() < Date.now()) e.date = 'Ese día ya pasó.';
    if (!cleanTimes.length) e.times = 'Agrega al menos una función.';
    if (venueName.trim().length < 2) e.venueName = 'Escribe el nombre del recinto.';
    if (mapsUrl.trim() && !MAPS.test(mapsUrl.trim())) e.mapsUrl = 'Pega el link de Google Maps del recinto.';
    tickets.forEach((t, i) => {
      if (!t.name.trim()) e[`t${i}`] = 'Ponle nombre al boleto.';
      else if (t.price === '' || Number(t.price) < 0) e[`t${i}`] = 'Escribe el precio (0 si es gratis).';
      else if (t.quantity === '' || Number(t.quantity) < 0) e[`t${i}`] = 'Escribe cuántos hay por función.';
    });
    return e;
  }, [title, date, cleanTimes, venueName, mapsUrl, tickets]);
  const show = (key: string) => (tried ? errors[key] : undefined);

  function setTicket(i: number, patch: Partial<Ticket>) {
    setTickets((list) => list.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (Object.keys(errors).length || busy) {
      toast.error(Object.values(errors)[0] ?? 'Revisa los datos.');
      return;
    }
    setBusy(true);
    try {
      const created = await http<Created>(`/admin/platform/clients/${orgId}/events`, {
        method: 'POST',
        body: {
          title: title.trim(),
          category,
          ...(description.trim() ? { description: description.trim() } : {}),
          date,
          showtimes: cleanTimes,
          ...(Number(duration) > 0 ? { durationMinutes: Math.round(Number(duration)) } : {}),
          venueName: venueName.trim(),
          ...(address.trim() ? { address: address.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(state.trim() ? { state: state.trim() } : {}),
          ...(mapsUrl.trim() ? { mapsUrl: mapsUrl.trim() } : {}),
          tickets: tickets.map((t) => ({ name: t.name.trim(), price: Number(t.price), quantity: Math.round(Number(t.quantity)) })),
        },
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.events.all });
      const n = created.events.length;
      toast.success(n > 1 ? `Evento creado con ${n} funciones (en borrador)` : 'Evento creado (en borrador)');
      // Siguiente paso: la página de venta (si el cliente aún no tiene una publicada, el aviso lo ofrece arriba).
      router.push(`/clients/${orgId}?nuevo=1`);
    } catch (error) {
      toast.error(errorText(error));
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Nuevo evento"
        description={`Para ${clientName}. Queda en borrador hasta que abras la venta.`}
        actions={
          <Link href={`/clients/${orgId}`} className={styles.back}>
            Cancelar
          </Link>
        }
      />

      <form className={styles.form} onSubmit={onSubmit} noValidate>
        <section className={styles.panel} aria-labelledby="ev-que">
          <h2 id="ev-que">Evento</h2>
          <Input label="Nombre" requiredMark value={title} onChange={(e) => setTitle(e.target.value)} error={show('title')} placeholder="Show de magia para toda la familia" autoFocus />
          <label className={styles.field}>
            <span className={styles.label}>Tipo de evento</span>
            <select className={styles.select} value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Descripción (opcional)</span>
            <textarea className={styles.textarea} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Lo que el público debe saber antes de comprar." />
          </label>
        </section>

        <section className={styles.panel} aria-labelledby="ev-cuando">
          <h2 id="ev-cuando">Fecha y funciones</h2>
          <div className={styles.row2}>
            <Input label="Día" type="date" requiredMark value={date} onChange={(e) => setDate(e.target.value)} error={show('date')} />
            <Input label="Duración de cada función (min)" type="number" inputMode="numeric" min={5} value={duration} onChange={(e) => setDuration(e.target.value)} />
          </div>
          <div className={styles.field}>
            <span className={styles.label}>
              Hora de cada función <span className={styles.req}>*</span>
            </span>
            <ul className={styles.times}>
              {times.map((t, i) => (
                <li key={i}>
                  <Input
                    aria-label={`Función ${i + 1}`}
                    type="time"
                    value={t}
                    onChange={(e) => setTimes((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                  {times.length > 1 ? (
                    <Button type="button" variant="ghost" size="md" onClick={() => setTimes((list) => list.filter((_, j) => j !== i))}>
                      Quitar
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            {show('times') ? <p className={styles.error}>{show('times')}</p> : null}
            <div className={styles.inline}>
              <Button type="button" variant="secondary" size="md" onClick={() => setTimes((list) => [...list, ''])} disabled={times.length >= 12}>
                Agregar función
              </Button>
              {cleanTimes.length ? <span className={styles.muted}>{cleanTimes.map(timeLabel).join(' · ')}</span> : null}
            </div>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="ev-donde">
          <h2 id="ev-donde">Recinto</h2>
          <Input
            label="Link de Google Maps"
            type="url"
            inputMode="url"
            value={mapsUrl}
            onChange={(e) => setMapsUrl(e.target.value)}
            error={show('mapsUrl')}
            hint="Es el botón «Cómo llegar» de la página de venta."
            placeholder="https://maps.app.goo.gl/…"
          />
          <Input label="Nombre del recinto" requiredMark value={venueName} onChange={(e) => setVenueName(e.target.value)} error={show('venueName')} placeholder="Auditorio Metropolitano" />
          <Input label="Dirección" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número y colonia" />
          <div className={styles.row2}>
            <Input label="Ciudad" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="Estado" value={state} onChange={(e) => setState(e.target.value)} />
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="ev-boletos">
          <h2 id="ev-boletos">Boletos</h2>
          <p className={styles.muted}>Precio en pesos con IVA y cuántos hay en cada función.</p>
          <ul className={styles.tickets}>
            {tickets.map((t, i) => (
              <li key={i}>
                <div className={styles.ticketRow}>
                  <Input label="Boleto" value={t.name} onChange={(e) => setTicket(i, { name: e.target.value })} placeholder="General" />
                  <Input label="Precio" type="number" inputMode="decimal" min={0} leading="$" value={t.price} onChange={(e) => setTicket(i, { price: e.target.value })} />
                  <Input label="Cupo por función" type="number" inputMode="numeric" min={0} value={t.quantity} onChange={(e) => setTicket(i, { quantity: e.target.value })} />
                </div>
                {show(`t${i}`) ? <p className={styles.error}>{show(`t${i}`)}</p> : null}
                {tickets.length > 1 ? (
                  <Button type="button" variant="ghost" size="md" onClick={() => setTickets((list) => list.filter((_, j) => j !== i))}>
                    Quitar boleto
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <div className={styles.inline}>
            <Button type="button" variant="secondary" size="md" onClick={() => setTickets((list) => [...list, { name: '', price: '', quantity: '' }])} disabled={tickets.length >= 8}>
              Agregar boleto
            </Button>
          </div>
        </section>

        <div className={styles.footer}>
          <Link href={`/clients/${orgId}`} className={styles.back}>
            Cancelar
          </Link>
          <Button type="submit" variant="primary" size="md" loading={busy} loadingLabel="Creando…">
            {cleanTimes.length > 1 ? `Crear evento con ${cleanTimes.length} funciones` : 'Crear evento'}
          </Button>
        </div>
      </form>
    </div>
  );
}
