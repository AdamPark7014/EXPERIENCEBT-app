import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { TicketPicker } from '@/components/TicketPicker';
import { resolveEventConfig } from '@/lib/event-config';
import { api } from '@/lib/api';
import { isHauntTimedEntry } from '@/lib/slots';
import type { EventDetail, EventListItem } from '@/lib/storefront-types';
import { SlotsPanel, type SeriesEventHit } from './slots-panel';
import styles from './boletos.module.scss';

async function tenantSlugFromRequest(): Promise<string | null> {
  const headerList = await headers();
  return headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
}

export async function generateMetadata(): Promise<Metadata> {
  const event = resolveEventConfig(await tenantSlugFromRequest());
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
  offers?: OfferHit[];
  sale?: { canPurchase?: boolean; state?: string };
  series?: { id: string } | null;
};

type PaymentConfig = {
  gateway?: string;
  mode?: string;
  productionReady?: boolean;
  buyerNote?: string;
  validation?: { missing?: string[]; ready?: boolean };
};

/**
 * Compra online sólo con Mercado Pago configurado (token presente).
 * Gateway se fuerza a MP en terror; sin MP_ACCESS_TOKEN no se vende.
 */
function onlineSalesOpen(cfg: PaymentConfig | null): boolean {
  if (cfg?.gateway !== 'MERCADOPAGO') return false;
  const missing = cfg.validation?.missing ?? [];
  return !missing.includes('MP_ACCESS_TOKEN');
}

function salesClosedCopy(cfg: PaymentConfig | null): { title: string; body: string } {
  if (cfg?.gateway === 'MERCADOPAGO') {
    const missingToken = (cfg.validation?.missing ?? []).includes('MP_ACCESS_TOKEN');
    if (missingToken) {
      return {
        title: 'Pago en línea aún no disponible',
        body:
          cfg.buyerNote ??
          'Mercado Pago está pendiente de configurar. Mientras tanto, compra en taquilla (efectivo o tarjeta).',
      };
    }
  }
  if (cfg?.gateway === 'BANORTE') {
    return {
      title: 'Pago en línea no disponible en este evento',
      body: 'Este despliegue no usa Banorte para la casa del terror. Si ves este mensaje, avisa a soporte — la venta online debe ser Mercado Pago.',
    };
  }
  return {
    title: 'La venta en línea abre muy pronto',
    body: 'Estamos terminando de conectar el pago en línea. Mientras tanto, tus boletos están disponibles en la taquilla del evento — efectivo y tarjeta.',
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

export default async function BoletosPage() {
  const tenantSlug = await tenantSlugFromRequest();
  const eventConfig = resolveEventConfig(tenantSlug);
  const timedHint =
    isHauntTimedEntry(tenantSlug) || isHauntTimedEntry(process.env.NEXT_PUBLIC_EVENT_SLUG);

  let event: EventHit | null = null;
  let payConfig: PaymentConfig | null = null;
  let loadError = false;
  let seriesEvents: SeriesEventHit[] = [];

  try {
    event = await api<EventHit>(`/discovery/events/${eventConfig.slug}`);
  } catch {
    loadError = true;
  }
  try {
    payConfig = await api<PaymentConfig>('/payments/config');
  } catch {
    payConfig = null;
  }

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

  const showSlots =
    seriesEvents.length > 1 ||
    (seriesEvents.length >= 1 && (timedHint || Boolean(event?.series)));
  const salesOpen = onlineSalesOpen(payConfig);
  const closedCopy = salesClosedCopy(payConfig);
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
                : 'Turnos'
              : eventConfig.brand === 'feria'
                ? 'Feria de Puebla · Boletos'
                : 'Boletos oficiales'}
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
                <strong>Cupo por horario</strong>
                <span aria-hidden="true">·</span>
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
                <strong>{eventConfig.scheduleLabel}</strong>
                <span aria-hidden="true">·</span>
                {eventConfig.hoursLabel}
                <span aria-hidden="true">·</span>
                {eventConfig.venue.name}
              </>
            )}
          </p>
        </div>
      </header>

      <main className={styles.shell}>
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
          <div className={styles.empty} role="alert">
            <h2>No pudimos cargar los boletos</h2>
            <p>
              Vuelve a intentarlo en un momento. Si el problema sigue, escríbenos y te
              ayudamos a completar tu compra.
            </p>
            <Link href="/" className={styles.emptyCta}>
              Volver al inicio
            </Link>
          </div>
        ) : (
          <TicketPicker
            eventId={event!.id}
            canPurchase={canPurchase}
            tiers={tiers.map((t) => ({
              id: t.id,
              name: t.name,
              blurb: t.blurb,
              perks: [...t.perks],
              featured: Boolean(t.featured),
              offerId: t.offer.id,
              price: Number(t.offer.basePrice),
              remaining: t.offer.remainingQuantity,
              maxPerOrder: t.offer.maxPerOrder ?? 10,
            }))}
          />
        )}
      </main>
    </div>
  );
}
