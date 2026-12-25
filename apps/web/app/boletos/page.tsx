import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { QueueGate } from '@/components/QueueGate';
import { CartNotice } from '@/components/CartNotice';
import { TicketPicker } from '@/components/TicketPicker';
import { resolveEventConfigForTenant } from '@/lib/tenant-page';
import { ApiError, api } from '@/lib/api';
import { finalUnitPrices } from '@/lib/final-prices';
import { fetchPaymentConfig, onlineSalesOpen, type PaymentConfig } from '@/lib/sales';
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
  venue?: { name?: string | null; city?: string | null } | null;
  image?: string | null;
  bannerImage?: string | null;
  metadata?: unknown;
  seatMap?: { snapshotData?: unknown } | null;
  offers?: OfferHit[];
  sale?: { canPurchase?: boolean; state?: string };
  series?: { id: string } | null;
  queueEnabled?: boolean;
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
  searchParams?: Promise<{ zona?: string | string[]; cantidad?: string | string[] }>;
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
  const timedHint =
    isHauntTimedEntry(tenantSlug) || isHauntTimedEntry(process.env.NEXT_PUBLIC_EVENT_SLUG);

  let event: EventHit | null = null;
  let payConfig: PaymentConfig | null = null;
  let loadError = false;
  let sinPublicar = false;
  let seriesEvents: SeriesEventHit[] = [];

  try {
    event = await api<EventHit>(`/discovery/events/${eventConfig.slug}`);
  } catch (e) {
    loadError = true;
    sinPublicar = e instanceof ApiError && e.status === 404;
  }
  payConfig = await fetchPaymentConfig();

  const wantSeriesList = timedHint || Boolean(event?.series);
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
      seriesEvents = (hauntRows.length ? hauntRows : rows).map((row) => toSeriesHit(row));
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

  // El orden y el copy vienen de la config; el precio y el cupo, del inventario
  // real. Así el sitio nunca anuncia un precio que la API no respalda.
  const tiers = eventConfig.tickets
    .map((tier) => {
      const offer = offers.find((o) => o.zone === tier.zone);
      return offer ? { ...tier, offer } : null;
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);

  // Precio final desde el primer clic (PROFECO, feb-2026): lo que se muestra por persona ya trae el
  // cargo por servicio y los impuestos, calculado por la misma API que cobra. Si la API no contesta,
  // se muestra el precio base y el desglose llega en el pago, como antes.
  const finalPrices = await finalUnitPrices(event?.id, tiers.map((t) => t.offer.id));

  return (
    <div className={styles.root}>
      <header className={styles.head}>
        <div className={styles.shell}>
          <Link href="/" className={styles.back}>
            ← Volver al inicio
          </Link>
          <p className={styles.kicker}>
            {showSlots
              ? eventConfig.brand === 'terror'
                ? 'Casa del Terror · Turnos'
                : 'Boletos oficiales'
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
              : 'Elige tus accesos'}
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
                <strong>{eventConfig.scheduleLabel}</strong>
                {[eventConfig.hoursLabel, eventConfig.venue.name]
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
      </header>

      <main className={styles.shell}>
        <CartNotice />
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
            eventConfig={eventConfig}
          />
        ) : loadError || tiers.length === 0 ? (
          <div className={styles.empty} role={sinPublicar ? 'status' : 'alert'}>
            <h2>{sinPublicar ? 'Muy pronto a la venta' : 'No pudimos cargar los boletos'}</h2>
            <p>
              {sinPublicar
                ? 'Los boletos de este evento todavía no están disponibles. Vuelve pronto: aquí mismo podrás comprarlos.'
                : 'Vuelve a intentarlo en un momento. Si el problema sigue, escríbenos y te ayudamos a completar tu compra.'}
            </p>
            <Link href="/" className={styles.emptyCta}>
              Volver al inicio
            </Link>
          </div>
        ) : (
          <QueueGate eventId={event!.id} enabled={canPurchase && Boolean(event!.queueEnabled)}>
          <TicketPicker
            eventId={event!.id}
            // El carrito y el pago muestran ESTE evento (antes caían al de la compilación: Feria o Pumpkin).
            eventTitle={event!.title ?? eventConfig.name}
            eventSlug={event!.slug}
            eventStartsAt={event!.startsAt ?? eventConfig.startsAt}
            venueName={event!.venue?.name ?? eventConfig.venue.name}
            venueCity={event!.venue?.city ?? eventConfig.venue.city}
            canPurchase={canPurchase}
            initialZone={zona}
            initialQuantity={cantidad}
            zoneView={
              event!.seatMap
                ? {
                    event: { metadata: event!.metadata, seatMap: event!.seatMap, offers: event!.offers ?? [] },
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
      </main>
    </div>
  );
}
