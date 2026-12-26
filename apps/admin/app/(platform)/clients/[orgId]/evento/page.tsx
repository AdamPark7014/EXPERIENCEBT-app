'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, PageHeader } from '@boletera/ui';
import { ArteConIa } from '@/components/ai-studio/ArteConIa';
import { arteParaEvento, olvidarArteDeEvento, useArteIa, type Interpretacion } from '@/components/ai-studio/use-arte-ia';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  duplicateTicketNames,
  eventFormSummary,
  eventFormWarnings,
  venueNameFromMapsLink,
} from '@/lib/event-form-checks';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import { useAiStudioStatus } from '@/lib/queries/ai-studio';
import { usePlatformClient } from '@/lib/queries/platform-clients';
import { draftAge, useFormDraft } from '@/lib/use-form-draft';
import styles from './evento.module.scss';

/**
 * Nuevo evento de un cliente (Adam, 13-12-2026: «Nuevo evento» regresaba al alta de cliente y el cliente quedaba
 * sin eventos). Una sola pantalla: qué, cuándo (con sus funciones), dónde y boletos. Queda en borrador; la página
 * de venta toma de aquí la fecha, las horas y el mapa.
 */

type Ticket = { name: string; price: string; quantity: string };
type SavedVenue = { id: string; name: string; address: string | null; city: string | null; state: string | null; website: string | null };
type CatalogVenue = { id: string; name: string; address: string | null; city: string | null; state: string | null; totalCapacity: number };
type Draft = {
  title: string;
  category: string;
  description: string;
  date: string;
  times: string[];
  duration: string;
  mapsUrl: string;
  venueName: string;
  address: string;
  city: string;
  state: string;
  tickets: Ticket[];
};
const EMPTY: Draft = {
  title: '',
  category: 'FAMILY',
  description: '',
  date: '',
  times: [''],
  duration: '60',
  mapsUrl: '',
  venueName: '',
  address: '',
  city: 'Puebla',
  state: 'Puebla',
  tickets: [{ name: 'General', price: '', quantity: '' }],
};
/** Colores con los que nace un cliente sin arte: todavía no tiene marca propia. */
const COLORES_BASE = ['#0a0a0a', '#171717'];
const count = new Intl.NumberFormat('es-MX');
const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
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
  const formRef = useRef<HTMLFormElement>(null);
  // El nombre del recinto lo escribió la persona: un link de mapa pegado después ya no lo pisa.
  const venueTyped = useRef(false);
  // Recinto del catálogo (importado de Palco4): su plano con zonas se copia al crear el evento.
  const [catalogVenueId, setCatalogVenueId] = useState<string | null>(null);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogTerm, setCatalogTerm] = useState('');

  const snapshot: Draft = { title, category, description, date, times, duration, mapsUrl, venueName, address, city, state, tickets };
  const applyDraft = (d: Draft) => {
    setTitle(d.title ?? '');
    setCategory(d.category || 'FAMILY');
    setDescription(d.description ?? '');
    setDate(d.date ?? '');
    setTimes(Array.isArray(d.times) && d.times.length ? d.times : ['']);
    setDuration(d.duration ?? '60');
    setMapsUrl(d.mapsUrl ?? '');
    setVenueName(d.venueName ?? '');
    setAddress(d.address ?? '');
    setCity(d.city ?? '');
    setState(d.state ?? '');
    setTickets(Array.isArray(d.tickets) && d.tickets.length ? d.tickets : EMPTY.tickets);
    venueTyped.current = Boolean(d.venueName);
  };
  // Arte del evento: la IA llena lo que viene escrito en el cartel sin pisar lo que ya capturó la persona.
  const aiReady = Boolean(useAiStudioStatus().data?.ai.configured);
  const actual = useRef(snapshot);
  actual.current = snapshot;
  const puestoPorIa = useRef<Partial<Draft>>({});
  const antesDeIa = useRef<Draft | null>(null);
  const [llenado, setLlenado] = useState<string[]>([]);
  // `null`: la persona no ha elegido; se propone según si el cliente ya tiene marca propia.
  const [ponerMarca, setPonerMarca] = useState<boolean | null>(null);
  // El arte viene del alta del cliente y ya quedó guardado en su ficha.
  const [yaGuardado, setYaGuardado] = useState<string[]>([]);
  const aplicarArte = (r: Interpretacion) => {
    const l = r.lectura;
    if (!l) return;
    const d = actual.current;
    const ia = puestoPorIa.current;
    const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const libre = (k: keyof Draft) => igual(d[k], EMPTY[k]) || igual(d[k], ia[k]);
    const cambios: Partial<Draft> = {};
    const dicho: string[] = [];
    const poner = <K extends keyof Draft>(k: K, valor: Draft[K] | '' | null | undefined, nombre?: string) => {
      if (!valor || !libre(k)) return;
      cambios[k] = valor;
      if (nombre) dicho.push(nombre);
    };
    const e = l.evento;
    poner('title', e.title, 'nombre');
    if (e.category !== 'OTHER' && CATEGORIES.some((c) => c.value === e.category)) poner('category', e.category, 'tipo de evento');
    poner('description', e.description, 'descripción');
    poner('date', e.date, 'día');
    poner('times', e.showtimes.length ? e.showtimes : null, 'funciones');
    poner('duration', e.durationMinutes ? String(e.durationMinutes) : null, 'duración');
    if (e.venueName && libre('venueName')) {
      cambios.venueName = e.venueName;
      dicho.push('recinto');
      poner('address', e.address);
      // Ciudad y estado van juntos: «Mérida, Puebla» es peor que un estado vacío.
      if (e.city && libre('city') && libre('state')) Object.assign(cambios, { city: e.city, state: e.state });
      // Si ese recinto está en el catálogo, sale abajo con su plano listo para elegir.
      setCatalogQuery(e.venueName);
    }
    poner('tickets', e.tickets.length ? e.tickets.map((t) => ({ name: t.name, price: String(t.price), quantity: '' })) : null, 'boletos y precios');
    antesDeIa.current ??= d;
    puestoPorIa.current = { ...ia, ...cambios };
    setLlenado((previo) => [...new Set([...previo, ...dicho])]);
    if (Object.keys(cambios).length) applyDraft({ ...d, ...cambios });
  };
  const olvidarIa = () => {
    antesDeIa.current = null;
    puestoPorIa.current = {};
    setLlenado([]);
  };
  const deshacerIa = () => {
    const antes = antesDeIa.current;
    if (!antes) return;
    const ia = puestoPorIa.current;
    const regreso = { ...actual.current };
    for (const k of Object.keys(ia) as (keyof Draft)[]) {
      if (JSON.stringify(regreso[k]) === JSON.stringify(ia[k])) Object.assign(regreso, { [k]: antes[k] });
    }
    applyDraft(regreso);
    setCatalogQuery('');
    olvidarIa();
  };
  const arte = useArteIa({ nombre: title, alLeer: aplicarArte });
  const { retomar } = arte;
  useEffect(() => {
    if (!orgId) return;
    // Un tic después: primero se recupera el borrador, si había.
    const t = window.setTimeout(() => {
      const previo = arteParaEvento(orgId);
      if (!previo) return;
      setYaGuardado(previo.artes.map((a) => a.id));
      retomar(previo.artes, previo.resultado);
    }, 0);
    return () => window.clearTimeout(t);
  }, [orgId, retomar]);

  const marcaIa = arte.artes.length ? arte.resultado?.marca?.suggestion : undefined;
  const tema = client.data?.organization.tenantTheme;
  const sinMarcaPropia = Boolean(tema && COLORES_BASE.includes((tema.primaryColor ?? '').toLowerCase()));
  // Si el arte viene del alta del cliente, su marca ya salió de ahí.
  const ofrecerMarca = Boolean(marcaIa && tema && !yaGuardado.length);
  const usarMarca = ofrecerMarca && (ponerMarca ?? sinMarcaPropia);

  /** Guarda el arte una vez creado el evento. Regresa lo que no se pudo, para decirlo sin perder el evento. */
  async function guardarArte(eventIds: string[]): Promise<string[]> {
    const fallas: string[] = [];
    const intenta = async (que: string, tarea: () => Promise<unknown>) => {
      try {
        await tarea();
      } catch {
        fallas.push(que);
      }
    };
    const { portada, logo } = arte;
    if (portada) {
      await intenta('el arte del evento', () =>
        http('/ai-studio/arte/evento', {
          method: 'POST',
          body: { eventIds, dataUrl: portada.dataUrl, tipo: portada.tipo === 'cartel' ? 'cartel' : 'foto' },
        }),
      );
    }
    // Las imágenes también van a la ficha del cliente: de ahí toma la IA el arte para armar su página.
    for (const a of arte.artes.filter((x) => x.tipo !== 'logo' && !yaGuardado.includes(x.id))) {
      await intenta(a.nombre, () => http(`/ai-studio/storefront/${orgId}/photos`, { method: 'POST', body: { dataUrl: a.dataUrl } }));
    }
    if (usarMarca && marcaIa) {
      await intenta('los colores', () =>
        http(`/admin/platform/clients/${orgId}`, {
          method: 'PATCH',
          body: { primaryColor: marcaIa.primaryColor, secondaryColor: marcaIa.secondaryColor, accentColor: marcaIa.accentColor },
        }),
      );
      if (logo) {
        await intenta('el logotipo', () =>
          http(`/admin/platform/clients/${orgId}/assets`, { method: 'POST', body: { kind: 'logo', dataUrl: logo.logoUrl } }),
        );
      }
    }
    return fallas;
  }

  const draft = useFormDraft<Draft>(orgId ? `evento:${orgId}` : null, snapshot, { empty: EMPTY, onRestore: applyDraft });

  // Recintos que este cliente ya usó: un toque los llena, sin capturarlos dos veces.
  const venues = useQuery({
    queryKey: ['platform', 'client-venues', orgId],
    queryFn: ({ signal }) => http<SavedVenue[]>(`/admin/platform/clients/${orgId}/venues`, { signal }),
    enabled: Boolean(orgId),
    staleTime: 60_000,
  });
  const fillVenue = (v: SavedVenue) => {
    venueTyped.current = true;
    setVenueName(v.name);
    setAddress(v.address ?? '');
    if (v.city) setCity(v.city);
    if (v.state) setState(v.state);
    if (v.website && MAPS.test(v.website)) setMapsUrl(v.website);
  };

  useEffect(() => {
    const t = window.setTimeout(() => setCatalogTerm(catalogQuery.trim()), 250);
    return () => window.clearTimeout(t);
  }, [catalogQuery]);
  const catalog = useQuery({
    queryKey: ['platform', 'venue-catalog', catalogTerm],
    queryFn: ({ signal }) => http<CatalogVenue[]>(`/admin/platform/venue-catalog?q=${encodeURIComponent(catalogTerm)}`, { signal }),
    enabled: catalogTerm.length >= 2,
    staleTime: 5 * 60_000,
  });
  const pickCatalog = (v: CatalogVenue) => {
    venueTyped.current = true;
    setCatalogVenueId(v.id);
    setVenueName(v.name);
    setAddress(v.address ?? '');
    if (v.city) setCity(v.city);
    if (v.state) setState(v.state);
    setCatalogQuery('');
  };

  // Pegar el link del mapa llena el nombre del recinto si sigue vacío.
  useEffect(() => {
    if (venueTyped.current || !MAPS.test(mapsUrl.trim())) return;
    const name = venueNameFromMapsLink(mapsUrl);
    if (name) setVenueName(name);
  }, [mapsUrl]);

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
    for (const i of duplicateTicketNames(tickets)) e[`t${i}`] = 'Ya hay un boleto con ese nombre. Cámbialo para que el público los distinga.';
    return e;
  }, [title, date, cleanTimes, venueName, mapsUrl, tickets]);
  const show = (key: string) => (tried ? errors[key] : undefined);
  const warnings = useMemo(() => eventFormWarnings({ date, times, tickets }), [date, times, tickets]);
  const warn = (key: string) => warnings.filter((w) => w.field === key);
  const summary = useMemo(() => eventFormSummary({ times, tickets }), [times, tickets]);

  function setTicket(i: number, patch: Partial<Ticket>) {
    setTickets((list) => list.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (busy) return;
    if (Object.keys(errors).length) {
      const n = Object.keys(errors).length;
      toast.error(n === 1 ? Object.values(errors)[0]! : `Faltan ${n} datos. Te llevo al primero.`);
      // Al primer campo con error: se ve y queda listo para escribir.
      window.requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error="true"]');
        first?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        first?.focus({ preventScroll: true });
      });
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
          ...(catalogVenueId ? { catalogVenueId } : {}),
          ...(address.trim() ? { address: address.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(state.trim() ? { state: state.trim() } : {}),
          ...(mapsUrl.trim() ? { mapsUrl: mapsUrl.trim() } : {}),
          tickets: tickets.map((t) => ({ name: t.name.trim(), price: Number(t.price), quantity: Math.round(Number(t.quantity)) })),
        },
      });
      draft.clear();
      const fallas = arte.artes.length ? await guardarArte(created.events.map((e) => e.id)) : [];
      olvidarArteDeEvento();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.events.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.platformClients.all }),
        queryClient.invalidateQueries({ queryKey: ['ai-studio', 'storefront', orgId] }),
      ]);
      if (fallas.length) toast.error(`El evento sí se creó, pero no se guardó: ${fallas.join(', ')}. Súbelo en la ficha del cliente.`);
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
    <div className={`${styles.page} ebt-fields`}>
      <PageHeader bordered={false}
        title="Nuevo evento"
        description={`Para ${clientName}. Queda en borrador hasta que abras la venta.`}
        actions={
          <Link href={`/clients/${orgId}`} className={styles.back}>
            Cancelar
          </Link>
        }
      />

      {draft.restored && draft.restoredAt ? (
        <div className={styles.restored} role="status">
          <span>
            <b>Recuperamos lo que habías escrito</b>
            <small>Se guardó solo {draftAge(draft.restoredAt)} en este navegador. Las imágenes no se guardan: adjúntalas de nuevo.</small>
          </span>
          <span className={styles.restoredActions}>
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => {
                applyDraft(EMPTY);
                venueTyped.current = false;
                setTried(false);
                olvidarIa();
                draft.clear();
              }}
            >
              Empezar de cero
            </button>
            <Button type="button" variant="secondary" size="md" onClick={draft.dismiss}>
              Seguir con esto
            </Button>
          </span>
        </div>
      ) : null}

      <div className={styles.layout}>
      <form ref={formRef} className={styles.form} onSubmit={onSubmit} noValidate>
        <ArteConIa
          arte={arte}
          titulo="Empieza con el arte del evento"
          ayuda={
            aiReady
              ? 'Sube el cartel, fotos o el logo. La IA llena nombre, fecha, recinto y precios con lo que diga el arte.'
              : 'Sube el cartel, fotos o el logo. Quedan guardados en el evento y en la página del cliente.'
          }
          llenado={llenado}
          onDeshacer={deshacerIa}
          conIa={aiReady}
          disabled={busy}
        />
        {ofrecerMarca && marcaIa ? (
          <label className={styles.marca}>
            <input type="checkbox" checked={usarMarca} onChange={(e) => setPonerMarca(e.target.checked)} />
            <span>
              <b>Usar estos colores{arte.logo ? ' y este logotipo' : ''} en la marca de {clientName}</b>
              <small>Cambia su panel y la página de todos sus eventos.</small>
            </span>
            <span className={styles.muestras} aria-hidden="true">
              {[marcaIa.primaryColor, marcaIa.secondaryColor, marcaIa.accentColor].map((c, i) => (
                <i key={i} style={{ background: c }} />
              ))}
            </span>
          </label>
        ) : null}

        <section className={styles.panel} aria-labelledby="ev-que">
          <h2 id="ev-que">
            <span className={styles.stepNo} aria-hidden="true">1</span>
            Evento
          </h2>
          <Input label="Nombre" requiredMark value={title} onChange={(e) => setTitle(e.target.value)} error={show('title')} placeholder="Show de magia para toda la familia" name="event-title" autoComplete="off" />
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
          <h2 id="ev-cuando">
            <span className={styles.stepNo} aria-hidden="true">2</span>
            Fecha y funciones
          </h2>
          <div className={styles.row2}>
            <Input
              label="Día"
              type="date"
              requiredMark
              value={date}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDate(e.target.value)}
              error={show('date')}
              hint={
                date && !errors.date
                  ? new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
                      new Date(`${date}T12:00:00-06:00`),
                    )
                  : undefined
              }
            />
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
            {show('times') ? (
              <p className={styles.error} data-error="true" tabIndex={-1}>
                {show('times')}
              </p>
            ) : null}
            {warn('date')
              .concat(warn('times'))
              .map((w) => (
                <p key={w.text} className={styles.warning}>
                  {w.text}
                </p>
              ))}
            <div className={styles.inline}>
              <Button type="button" variant="secondary" size="md" onClick={() => setTimes((list) => [...list, ''])} disabled={times.length >= 12}>
                Agregar función
              </Button>
              {cleanTimes.length ? <span className={styles.muted}>{cleanTimes.map(timeLabel).join(' · ')}</span> : null}
            </div>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="ev-donde">
          <h2 id="ev-donde">
            <span className={styles.stepNo} aria-hidden="true">3</span>
            Recinto
          </h2>
          {venues.data?.length ? (
            <div className={styles.field}>
              <span className={styles.label}>Recintos que ya usó este cliente</span>
              <div className={styles.chips}>
                {venues.data.slice(0, 6).map((v) => (
                  <button key={v.id} type="button" className={styles.chip} aria-pressed={venueName.trim() === v.name} onClick={() => { setCatalogVenueId(null); fillVenue(v); }}>
                    {v.name}
                    {v.city ? <small>{v.city}</small> : null}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className={styles.field}>
            <Input
              label="Buscar en el catálogo de recintos"
              type="search"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="Auditorio, teatro o ciudad"
              hint={catalogVenueId ? 'Se usará el plano del catálogo con sus zonas y aforo.' : 'Trae dirección, aforo y plano con zonas.'}
              name="venue-catalog"
              autoComplete="off"
            />
            {catalogTerm.length >= 2 && catalog.data ? (
              catalog.data.length ? (
                <div className={styles.chips}>
                  {catalog.data.slice(0, 8).map((v) => (
                    <button key={v.id} type="button" className={styles.chip} aria-pressed={catalogVenueId === v.id} onClick={() => pickCatalog(v)}>
                      {v.name}
                      <small>
                        {[v.city, v.totalCapacity ? `${v.totalCapacity.toLocaleString('es-MX')} lugares` : null].filter(Boolean).join(' · ')}
                      </small>
                    </button>
                  ))}
                </div>
              ) : (
                <p className={styles.muted}>No hay recintos con ese nombre. Captúralo abajo.</p>
              )
            ) : null}
          </div>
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
          <Input label="Nombre del recinto" requiredMark value={venueName}
            onChange={(e) => {
              venueTyped.current = e.target.value.trim() !== '';
              setVenueName(e.target.value);
              setCatalogVenueId(null);
            }} error={show('venueName')} placeholder="Auditorio Metropolitano" name="venue-name" autoComplete="off" />
          <Input label="Dirección" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número y colonia" name="street-address" autoComplete="street-address" />
          <div className={styles.row2}>
            <Input label="Ciudad" name="city" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="Estado" name="state" autoComplete="address-level1" value={state} onChange={(e) => setState(e.target.value)} />
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="ev-boletos">
          <h2 id="ev-boletos">
            <span className={styles.stepNo} aria-hidden="true">4</span>
            Boletos
          </h2>
          <p className={styles.muted}>Precio en pesos con IVA y cuántos hay en cada función.</p>
          <ul className={styles.tickets}>
            {tickets.map((t, i) => (
              <li key={i}>
                <div className={styles.ticketRow}>
                  <Input label="Boleto" value={t.name} onChange={(e) => setTicket(i, { name: e.target.value })} placeholder="General" />
                  <Input label="Precio" type="number" inputMode="decimal" min={0} leading="$" value={t.price} onChange={(e) => setTicket(i, { price: e.target.value })} />
                  <Input label="Cupo por función" type="number" inputMode="numeric" min={0} value={t.quantity} onChange={(e) => setTicket(i, { quantity: e.target.value })} />
                </div>
                {show(`t${i}`) ? (
                  <p className={styles.error} data-error="true" tabIndex={-1}>
                    {show(`t${i}`)}
                  </p>
                ) : null}
                {warn(`t${i}`).map((w) => (
                  <p key={w.text} className={styles.warning}>
                    {w.text}
                  </p>
                ))}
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

        {summary.shows > 0 && summary.perShow > 0 ? (
          <div className={styles.summary} role="status" aria-label="Lo que se va a crear">
            <span>
              <b>{summary.shows}</b> {summary.shows === 1 ? 'función' : 'funciones'}
            </span>
            <span>
              <b>{count.format(summary.total)}</b> boletos{summary.shows > 1 ? ` (${count.format(summary.perShow)} por función)` : ''}
            </span>
            <span>
              <b>{summary.revenue > 0 ? money.format(summary.revenue) : 'Gratis'}</b>
              {summary.revenue > 0 ? ' si se agota' : ''}
            </span>
          </div>
        ) : null}

        <div className={styles.footer}>
          <Link href={`/clients/${orgId}`} className={styles.back}>
            Cancelar
          </Link>
          <Button type="submit" variant="primary" size="lg" className="ebt-cta" loading={busy} loadingLabel="Creando…">
            {cleanTimes.length > 1 ? `Crear evento con ${cleanTimes.length} funciones` : 'Crear evento'}
          </Button>
        </div>
      </form>

      <aside className={styles.preview} aria-label="Vista previa del boleto">
        <p className={styles.previewLabel}>Así queda</p>
        <div className={styles.ticket}>
          {arte.portada ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.ticketArte} src={arte.portada.dataUrl} alt="Arte del evento" />
          ) : null}
          <div className={styles.ticketTop}>
            <span className={styles.ticketOrg}>{clientName}</span>
            <strong className={styles.ticketTitle} data-empty={!title.trim()}>
              {title.trim() || 'Nombre del evento'}
            </strong>
            <span className={styles.ticketVenue} data-empty={!venueName.trim()}>
              {venueName.trim() || 'Recinto'}
              {venueName.trim() && city.trim() ? ` · ${city.trim()}` : ''}
            </span>
          </div>
          <div className={styles.ticketCut} aria-hidden="true" />
          <dl className={styles.ticketFacts}>
            <div>
              <dt>Día</dt>
              <dd data-empty={!date}>
                {date
                  ? new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(
                      new Date(`${date}T12:00:00-06:00`),
                    )
                  : 'Por elegir'}
              </dd>
            </div>
            <div>
              <dt>{cleanTimes.length > 1 ? 'Funciones' : 'Función'}</dt>
              <dd data-empty={!cleanTimes.length}>{cleanTimes.length ? cleanTimes.map(timeLabel).join(' · ') : 'Por elegir'}</dd>
            </div>
          </dl>
          <ul className={styles.ticketPrices}>
            {tickets.map((t, i) => (
              <li key={i} data-empty={!t.name.trim() || t.price === ''}>
                <span>{t.name.trim() || 'Boleto'}</span>
                <b>{t.price === '' ? '$ —' : Number(t.price) > 0 ? money.format(Number(t.price)) : 'Gratis'}</b>
              </li>
            ))}
          </ul>
        </div>
        <dl className={styles.totals}>
          <div>
            <dt>Boletos</dt>
            <dd>{summary.total > 0 ? count.format(summary.total) : '—'}</dd>
          </div>
          <div>
            <dt>Si se agota</dt>
            <dd>{summary.revenue > 0 ? money.format(summary.revenue) : '—'}</dd>
          </div>
        </dl>
        {warnings.length ? (
          <p className={styles.previewWarn}>
            {warnings.length === 1 ? 'Hay un dato que revisar' : `Hay ${warnings.length} datos que revisar`} antes de crear.
          </p>
        ) : null}
      </aside>
      </div>
    </div>
  );
}
