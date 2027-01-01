import { AbreSola, Faltan } from '@/components/AperturaVenta';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { QueueGate } from '@/components/QueueGate';
import { CartNotice } from '@/components/CartNotice';
import { SiteHeader } from '@/components/SiteHeader';
import { foto } from '@/components/auto/photo';
import { TicketPicker } from '@/components/TicketPicker';
import { WaitlistSignup } from '@/components/WaitlistSignup';
import { resolveEventConfigForTenant, scheduleLabel } from '@/lib/tenant-page';
import { formatPrice, type TicketTier } from '@/lib/event-config';
import { abonosALaVenta, cuantasFechas } from '@/lib/abonos';
import { ApiError, api } from '@/lib/api';
import { finalUnitPrices } from '@/lib/final-prices';
import { separarEventos } from '@/lib/boletos-eventos';
import { longDateTime, moneyExact } from '@/lib/format';
import { cambioDeVenta, fetchPaymentConfig, onlineSalesOpen, type PaymentConfig, type VentaDeEvento } from '@/lib/sales';
import { isHauntTimedEntry } from '@/lib/slots';
import type { EventDetail, EventListItem } from '@/lib/storefront-types';
import { SlotsPanel, type SeriesEventHit } from './slots-panel';
import styles from './boletos.module.scss';

async function tenantSlugFromRequest(): Promise<string | null> {
  const headerList = await headers();
  return headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
}

export async function generateMetadata(): Promise<Metadata> {
  const event = await resolveEventConfigForTenant(await tenantSlugFromRequest());
  return {
    title: 'Boletos',
    description: `Compra tus accesos para ${event.name} · ${event.scheduleLabel} en ${event.venue.name}.`,
  };
}

// El inventario cambia con cada venta: nunca servir esta página cacheada.
export const dynamic = 'force-dynamic';

type OfferHit = {
  id: string;
  name: string;
  description?: string | null;
  zone: string;
  basePrice: string;
  remainingQuantity: number;
  maxPerOrder?: number;
  isAvailable?: boolean;
};

type EventHit = {
  id: string;
  slug: string;
  title?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  venue?: { name?: string | null; city?: string | null } | null;
  image?: string | null;
  bannerImage?: string | null;
  /** Accesos que salen en el mapa. El mapa (hasta 3 MB) se baja solo al tocar «Ver desde aquí». */
  mapZones?: string[];
  offers?: OfferHit[];
  sale?: VentaDeEvento;
  series?: { id: string } | null;
  queueEnabled?: boolean;
  /** Cuánto se aparta un boleto, en segundos. */
  holdExpiration?: number;
};

function salesClosedCopy(
  cfg: PaymentConfig | null,
  brand: string,
): { title: string; body: string } {
  // Nunca mostrar al comprador notas técnicas del backend (variables, llaves).
  if (brand === 'feria') {
    return {
      title: 'La venta en línea abre el 15 de enero',
      body: 'Ese día podrás comprar aquí con tarjeta y recibir tu QR al instante. Mientras tanto, revisa los precios y arma tu visita.',
    };
  }
  if (cfg?.gateway === 'MERCADOPAGO') {
    const missingToken = (cfg.validation?.missing ?? []).includes('MP_ACCESS_TOKEN');
    if (missingToken) {
      return {
        title: 'Pago en línea aún no disponible',
        body: 'Muy pronto podrás pagar aquí con tarjeta. Mientras tanto, compra en taquilla (efectivo o tarjeta).',
      };
    }
  }
  if (cfg?.gateway === 'BANORTE') {
    return {
      title: 'La venta en línea abre muy pronto',
      body: 'Estamos terminando de conectar el pago en línea. Revisa los boletos y sus precios mientras tanto.',
    };
  }
  // No se promete taquilla: no todos los eventos tienen venta física.
  return {
    title: 'La venta en línea abre muy pronto',
    body: 'Estamos terminando de conectar el pago en línea. Revisa los boletos y sus precios; en cuanto abra podrás comprar aquí y recibir tu QR al instante.',
  };
}

function toSeriesHit(item: EventListItem | EventDetail): SeriesEventHit {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    startsAt: item.startsAt,
    endsAt: item.endsAt,
    venue: item.venue,
    sale: item.sale,
    offers: item.offers?.map((o) => ({
      id: o.id,
      name: o.name,
      zone: o.zone,
      basePrice: o.basePrice,
      remainingQuantity: o.remainingQuantity,
      isAvailable: o.isAvailable,
    })),
  };
}

export default async function BoletosPage({
  searchParams,
}: {
  searchParams?: Promise<{ zona?: string | string[]; cantidad?: string | string[]; evento?: string | string[] }>;
}) {
  // El mapa del evento liga a /boletos?zona=<zona>: ese boleto llega elegido.
  // Los anillos en tramos mandan «zona~2»; el boleto es el de la zona.
  const query = await searchParams;
  const zonaRaw = query?.zona;
  const pedidos = Math.trunc(Number(Array.isArray(query?.cantidad) ? query.cantidad[0] : query?.cantidad));
  const cantidad = Number.isFinite(pedidos) && pedidos > 0 ? pedidos : 1;
  const zona = (Array.isArray(zonaRaw) ? zonaRaw[0] : zonaRaw)?.split('~')[0]?.trim() || null;
  const tenantSlug = await tenantSlugFromRequest();
  const eventConfig = await resolveEventConfigForTenant(tenantSlug);
  // Cliente con varios eventos a la venta: /boletos?evento=<slug> compra ese; sin nada, el principal.
  const eventoRaw = Array.isArray(query?.evento) ? query.evento[0] : query?.evento;
  const pedido = eventoRaw && /^[a-z0-9-]{1,120}$/i.test(eventoRaw) ? eventoRaw : null;
  const timedHint =
    isHauntTimedEntry(tenantSlug) || isHauntTimedEntry(process.env.NEXT_PUBLIC_EVENT_SLUG);

  let event: EventHit | null = null;
  let payConfig: PaymentConfig | null = null;
  let loadError = false;
  let sinPublicar = false;
  let seriesEvents: SeriesEventHit[] = [];

  try {
    event = pedido
      ? await api<EventHit>(`/discovery/events/${pedido}?lite=1`).catch(() => null)
      : null;
    event ??= await api<EventHit>(`/discovery/events/${eventConfig.slug}?lite=1`);
  } catch (e) {
    loadError = true;
    sinPublicar = e instanceof ApiError && e.status === 404;
  }
  const [cfg, abonos] = await Promise.all([fetchPaymentConfig(), abonosALaVenta()]);
  payConfig = cfg;

  // Liga a un evento que ya no se vende: se dice, no se cambia por otro en silencio.
  const pedidoSinVenta = Boolean(pedido) && event?.slug !== pedido;
  // Lo que dice la página sale del evento que se compra; la ficha solo describe al principal.
  const esPrincipal = !event || event.slug === eventConfig.slug;
  let otros: SeriesEventHit[] = [];
  const varios = eventConfig.brand === 'auto' && Boolean(event);
  const wantSeriesList = timedHint || Boolean(event?.series) || varios;
  if (wantSeriesList) {
    try {
      const listed = await api<EventListItem[]>('/discovery/events?limit=100');
      const rows = listed.filter((row) => Boolean(row.startsAt));
      const hauntRows = timedHint
        ? rows.filter(
            (row) =>
              isHauntTimedEntry(row.slug) || row.slug.startsWith('terror'),
          )
        : rows;
      const hits = (hauntRows.length ? hauntRows : rows).map((row) => toSeriesHit(row));
      if (varios && event && !timedHint) {
        const partes = separarEventos(event, hits);
        seriesEvents = event.series ? partes.fechas : [];
        otros = partes.otros;
      } else {
        seriesEvents = hits;
      }
    } catch {
      seriesEvents = [];
    }
  }

  // La entrada de feria vale cualquier día: no hay turnos que elegir.
  const showSlots =
    eventConfig.brand !== 'feria' &&
    (seriesEvents.length > 1 ||
      // Con una sola fecha no hay nada que elegir: directo a la cantidad.
      (seriesEvents.length >= 1 && timedHint));
  const salesOpen = onlineSalesOpen(payConfig);
  const closedCopy = salesClosedCopy(payConfig, eventConfig.brand);
  const offers = (event?.offers ?? []).filter((o) => o.isAvailable !== false);
  const canPurchase = salesOpen && event?.sale?.canPurchase !== false;
  const cambio = cambioDeVenta(event?.id, event?.sale);

  // El orden y el copy vienen de la config; el precio y el cupo, del inventario
  // real. Así el sitio nunca anuncia un precio que la API no respalda.
  const tickets: TicketTier[] = esPrincipal
    ? [...eventConfig.tickets]
    : offers.map((o) => ({ id: o.zone, zone: o.zone, name: o.name, price: Number(o.basePrice), blurb: o.description ?? '', perks: [] }));
  const tiers = tickets
    .map((tier) => {
      const offer = offers.find((o) => o.zone === tier.zone);
      return offer ? { ...tier, offer } : null;
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);

  // Precio final desde el primer clic (PROFECO, feb-2026): lo que se muestra por persona ya trae el
  // cargo por servicio y los impuestos, calculado por la misma API que cobra. Si la API no contesta,
  // se muestra el precio base y el desglose llega en el pago, como antes.
  const finalPrices = await finalUnitPrices(event?.id, tiers.map((t) => t.offer.id));

  const agotado = salesOpen && !cambio && tiers.length > 0 && tiers.every((t) => t.offer.remainingQuantity <= 0);

  const fotoCabeza = eventConfig.brand === 'feria' || esPrincipal ? eventConfig.foto : undefined;

  return (
    <div className={styles.root} data-fondo-liso="">
      <SiteHeader theme="dark" />
      <main>
      <div className={styles.head} data-foto={fotoCabeza ? '' : undefined}>
        <div className={styles.shell}>
          <div>
            <p className={styles.kicker}>
              {showSlots
                ? eventConfig.brand === 'terror'
                  ? 'Casa del Terror · Turnos'
                  : `Boletos · ${event?.title || eventConfig.name}`
                : eventConfig.brand === 'feria'
                  ? 'Boletos oficiales'
                  : // Quien llega directo a /boletos sabe qué evento compra.
                    `Boletos · ${event?.title || eventConfig.name}`}
            </p>
            <h1 className={styles.title}>
              {showSlots
                ? eventConfig.brand === 'terror'
                  ? 'Tu turno'
                  : 'Elige fecha y horario'
                : sinPublicar
                  ? 'Precios'
                  : agotado
                    ? 'Boletos agotados'
                    : 'Elige tus boletos'}
            </h1>
            <p className={styles.sub}>
              {showSlots ? (
                <>
                  {eventConfig.brand === 'terror' ? (
                    <>
                      <strong>Cupo por horario</strong>
                      <span aria-hidden="true">·</span>
                    </>
                  ) : null}
                  {seriesEvents[0]?.venue?.name ?? eventConfig.venue.name}
                  {eventConfig.brand === 'terror' ? (
                    <>
                      <span aria-hidden="true">·</span>
                      Acceso con QR
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  {/* Solo los datos que hay: sin horario no queda un «·» suelto. */}
                  <strong>
                    {esPrincipal ? eventConfig.scheduleLabel : scheduleLabel(event?.startsAt ?? null, event?.endsAt ?? null)}
                  </strong>
                  {(esPrincipal
                    ? // Algunas fichas traen un consejo («Llega con tiempo…») donde va el horario.
                      [/\d/.test(eventConfig.hoursLabel) ? eventConfig.hoursLabel : '', eventConfig.venue.name]
                    : [event?.venue?.name ?? '']
                  )
                    .filter((x) => x && x.trim())
                    .map((x) => (
                      <span key={x} className={styles.subPart}>
                        <span aria-hidden="true">·</span>
                        <span className={styles.subItem}>{x}</span>
                      </span>
                    ))}
                </>
              )}
            </p>
          </div>
          {fotoCabeza ? (
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...foto(fotoCabeza)} sizes="(max-width: 899px) 1px, 50vw" alt="" width={1920} height={1080} loading="lazy" decoding="async" />
            </figure>
          ) : null}
        </div>
      </div>

      <div className={styles.shell}>
        <CartNotice />
        {salesOpen ? <AbreSola cambio={cambio} conFila={Boolean(event?.queueEnabled)} /> : null}
        {/* Aún no abre su venta: se dice cuándo, no solo «muy pronto» en el botón. */}
        {salesOpen && !showSlots && cambio && (
          <div className={styles.notice} role="status">
            <h2>La venta abre el {longDateTime(cambio.cuando)}</h2>
            <p>
              <strong><Faltan cambio={cambio} /></strong>.{' '}
              {Date.parse(cambio.cuando) - cambio.ahora < 86_400_000
                ? 'Deja esta página abierta: los botones para comprar aparecen solos.'
                : 'Mientras tanto, revisa los boletos y sus precios.'}
            </p>
          </div>
        )}
        {pedidoSinVenta && event && (
          <div className={styles.notice} role="status">
            <h2>Ese evento no está a la venta</h2>
            <p>Estos son los boletos de {event.title ?? eventConfig.name}.</p>
          </div>
        )}
        {!salesOpen && (showSlots || !loadError) && (
          <div className={styles.notice} role="status">
            <h2>{closedCopy.title}</h2>
            <p>{closedCopy.body}</p>
          </div>
        )}

        {showSlots ? (
          <SlotsPanel
            events={seriesEvents}
            salesOpen={salesOpen}
            eventConfig={esPrincipal ? eventConfig : { ...eventConfig, tickets: [] }}
            initialId={event?.id}
          />
        ) : sinPublicar && tickets.length > 0 ? (
          <section className={styles.precios} aria-label="Precios">
            <p className={styles.aviso}>
              <strong>Muy pronto a la venta.</strong> En cuanto abra, los compras aquí mismo.
            </p>
            <ul>
              {tickets.map((t) => {
                const m = t.name.match(/^(.*?)\s*\(([^)]+)\)$/);
                const nota = [m?.[2], t.blurb].filter(Boolean).join('. ');
                return (
                  <li key={t.id}>
                    <div>
                      <h2>{m ? m[1] : t.name}</h2>
                      {nota ? <p>{nota.charAt(0).toLocaleUpperCase('es-MX') + nota.slice(1)}</p> : null}
                    </div>
                    <strong>{formatPrice(t.price)}</strong>
                  </li>
                );
              })}
            </ul>
            <Link href="/" className={styles.conoce}>
              Conoce el evento
            </Link>
          </section>
        ) : loadError || tiers.length === 0 ? (
          <div className={styles.empty} role={sinPublicar ? 'status' : 'alert'}>
            <h2>{sinPublicar ? 'Muy pronto a la venta' : 'No pudimos cargar los boletos'}</h2>
            <p>
              {sinPublicar
                ? 'Los boletos todavía no están disponibles. Vuelve pronto: aquí mismo podrás comprarlos.'
                : 'Vuelve a intentarlo en un momento.'}
            </p>
            <Link href="/" className={styles.emptyCta}>
              {sinPublicar ? 'Conoce el evento' : 'Volver al inicio'}
            </Link>
          </div>
        ) : agotado ? (
          <WaitlistSignup eventId={event!.id} eventTitle={event!.title ?? eventConfig.name} />
        ) : (
          <QueueGate eventId={event!.id} enabled={canPurchase && Boolean(event!.queueEnabled)}>
          <TicketPicker
            eventId={event!.id}
            // El carrito y el pago muestran ESTE evento (antes caían al de la compilación: Feria o Pumpkin).
            eventTitle={event!.title ?? eventConfig.name}
            eventSlug={event!.slug}
            eventStartsAt={event!.startsAt ?? eventConfig.startsAt}
            eventEndsAt={event!.endsAt ?? undefined}
            holdSeconds={event!.holdExpiration}
            venueName={event!.venue?.name ?? eventConfig.venue.name}
            venueCity={event!.venue?.city ?? eventConfig.venue.city}
            canPurchase={canPurchase}
            initialZone={zona}
            initialQuantity={cantidad}
            zoneView={
              event!.mapZones?.length
                ? {
                    zones: event!.mapZones,
                    sign: event!.title ?? null,
                    poster: (event!.bannerImage || event!.image)?.split('#')[0] || null,
                  }
                : null
            }
            tiers={tiers.map((t) => ({
              id: t.id,
              zone: t.zone,
              name: t.name,
              blurb: t.blurb,
              perks: [...t.perks],
              featured: Boolean(t.featured),
              offerId: t.offer.id,
              price: finalPrices.get(t.offer.id)?.total ?? Number(t.offer.basePrice),
              serviceFee: finalPrices.get(t.offer.id)?.fees ?? 0,
              remaining: t.offer.remainingQuantity,
              maxPerOrder: t.offer.maxPerOrder ?? 10,
            }))}
          />
          </QueueGate>
        )}
        {abonos.length > 0 && (
          <nav className={styles.otros} aria-label="Abonos">
            <p>¿Vienes a varias fechas?</p>
            <ul>
              {abonos.slice(0, 4).map((a) => (
                <li key={a.id}>
                  <Link href={`/abonos/${a.slug}`}>
                    <strong>{a.name}</strong>
                    <span>
                      {cuantasFechas(a)} · {a.soldOut ? 'Agotado' : moneyExact(a.total, a.currency)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {/* Al final: quien ya está aquí viene por este evento. */}
        {otros.length > 0 && (
          <nav className={styles.otros} aria-label="Otros eventos a la venta">
            <p>¿Buscas otro evento?</p>
            <ul>
              {otros.map((o) => (
                <li key={o.id}>
                  <Link href={`/boletos?evento=${encodeURIComponent(o.slug)}`}>
                    <strong>{o.title}</strong>
                    <span>{longDateTime(o.startsAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      </main>
    </div>
  );
}
