import { AbreSola, Faltan } from '@/components/AperturaVenta';
import { cambioDeVenta } from '@/lib/sales';
import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { EventPosterArt } from '@/components/EventPosterArt';
import { WaitlistSignup } from '@/components/WaitlistSignup';
import { ZoneOfferButtons } from '@/components/ZoneOfferButtons';
import { AvailabilityBadge } from '@/components/storefront/AvailabilityBadge';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { EventCard } from '@/components/storefront/EventCard';
import { JsonLd } from '@/components/storefront/JsonLd';
import { finalUnitPrices } from '@/lib/final-prices';
import {
  TRUST_OFFICIAL,
  TRUST_QR,
  TrustRow,
  trustPayment,
  trustTransfer,
} from '@/components/storefront/TrustRow';
import { apiCached, apiCachedSafe, apiSafe, REVALIDATE } from '@/lib/api';
import { holdMinutesFromSeconds } from '@/lib/hold';
import {
  categoryLabel,
  fromPrice,
  fechaDelEvento,
  longDateTime,
  timeOfDay,
  toAmount,
} from '@/lib/format';
import {
  absoluteUrl,
  canonical,
  eventJsonLd,
  mapsUrl,
} from '@/lib/seo';
import { resolveEventConfigForTenant, resolveSiteNameForTenant } from '@/lib/tenant-page';
import { flatSeats, normalizeSeatMap } from '@boletera/venue-engine';
import type {
  EventDetail,
  EventListItem,
  GatewayConfig,
} from '@/lib/storefront-types';
import { SALE_STATE_MESSAGE } from '@/lib/storefront-types';
import { QueueGate } from '@/components/QueueGate';
import { TrackingPixels } from '@/components/storefront/TrackingPixels';
import { remainingFromOffers } from '@/lib/slots';
import { EventPurchaseClient } from './EventPurchaseClient';
import styles from './event.module.scss';

async function loadEvent(slug: string): Promise<EventDetail> {
  try {
    return await apiCached<EventDetail>(
      `/discovery/events/${slug}`,
      REVALIDATE.event,
      [`event:${slug}`],
    );
  } catch {
    notFound();
  }
  // Unreachable — notFound() never returns — keeps TS definite-assignment happy.
  throw new Error('unreachable');
}

async function loadRelated(event: EventDetail, slug: string): Promise<EventListItem[]> {
  const all = await apiCachedSafe<EventListItem[]>(
    '/discovery/events?limit=40',
    REVALIDATE.listing,
    ['events:listing'],
  );
  if (!all?.length) return [];

  const others = all.filter((e) => e.slug !== slug);
  const matched = others
    .filter(
      (e) =>
        (event.category && e.category === event.category) ||
        (event.venue?.city && e.venue?.city === event.venue.city),
    )
    .slice(0, 4);

  if (matched.length >= 3) return matched;
  return others.slice(0, 4);
}

/**
 * Precio final desde el primer clic (PROFECO, feb-2026), igual que en /boletos: cada zona trae ya el cargo por servicio y
 * los impuestos, calculados por la misma API que cobra. Si la API no contesta quedan los precios base y se dice.
 */
async function withFinalPrices(event: EventDetail): Promise<{ event: EventDetail; preciosFinales: boolean }> {
  const finals = await finalUnitPrices(event.id, event.offers.map((o) => o.id));
  if (event.offers.length === 0 || !event.offers.every((o) => finals.has(o.id))) return { event, preciosFinales: false };
  return {
    event: { ...event, offers: event.offers.map((o) => ({ ...o, basePrice: String(finals.get(o.id)!.total) })) },
    preciosFinales: true,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  // Nombre del sitio por tenant (el default de módulo sale del build y no es la tienda que se visita).
  const siteName = await resolveSiteNameForTenant((await headers()).get('x-ebt-tenant'));
  try {
    const event = await apiCached<EventDetail>(
      `/discovery/events/${slug}`,
      REVALIDATE.event,
      [`event:${slug}`],
    );
    const venue = [event.venue?.name, event.venue?.city].filter(Boolean).join(', ');
    const title = `${event.title} | Boletos oficiales`;
    const description =
      event.storefront?.metaDescription ||
      event.description?.slice(0, 155) ||
      `Compra boletos oficiales para ${event.title}${venue ? ` en ${venue}` : ''} · ${fechaDelEvento(event.startsAt, event.endsAt)}.`;
    const image = absoluteUrl(event.bannerImage || event.image);
    const url = canonical(`/events/${slug}`);
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url,
        siteName,
        type: 'website',
        locale: 'es_MX',
        images: image ? [{ url: image }] : undefined,
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: image ? [image] : undefined,
      },
      alternates: { canonical: url },
    };
  } catch {
    return { title: `Evento | ${siteName}` };
  }
}

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ zone?: string; de?: string; utm_source?: string }>;
}) {
  const { slug } = await params;
  const { zone, de, utm_source } = await searchParams;
  const [loaded, tienda] = await Promise.all([
    loadEvent(slug),
    resolveEventConfigForTenant((await headers()).get('x-ebt-tenant')),
  ]);
  // La tienda con página propia ya cuenta el evento en su portada y vende en /boletos: aquí salía una segunda versión,
  // sin su diseño. Solo se queda si hay butacas numeradas, que se eligen en el mapa de esta página.
  if ((tienda.brand === 'auto' || tienda.brand === 'feria') && flatSeats(normalizeSeatMap(loaded.seatMap?.snapshotData)).length === 0) {
    const esPrincipal = loaded.slug === tienda.slug;
    const compra = new URLSearchParams({ ...(esPrincipal ? {} : { evento: loaded.slug }), ...(zone ? { zona: zone } : {}) });
    // El medio por el que llegó (`?de=instagram`) sigue en la dirección: se guarda en el navegador al abrir la página.
    const medio = [de, utm_source].flat().find(Boolean);
    if (medio) compra.set('de', medio);
    const cola = compra.size ? `?${compra}` : '';
    redirect(`${esPrincipal && !zone ? '/' : '/boletos'}${cola}`);
  }
  const [related, { event, preciosFinales }, payments] = await Promise.all([
    loadRelated(loaded, slug),
    withFinalPrices(loaded),
    apiSafe<GatewayConfig>('/payments/config'),
  ]);

  const currency = event.currency || 'MXN';
  const prices = event.offers
    .map((o) => toAmount(o.basePrice))
    .filter((n) => Number.isFinite(n) && n > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;

  const transferAllowed =
    !(event.transferAllowed === false || event.nonTransferable);
  const canPurchase = event.sale?.canPurchase ?? true;
  const saleState = event.sale?.state;
  const saleMessage = event.sale?.message || (saleState ? SALE_STATE_MESSAGE[saleState] : null);
  const opensAt = event.sale?.countdownTo ?? event.sale?.nextChangeAt ?? null;
  const cambio = cambioDeVenta(event.id, event.sale);

  const remainingKnown = event.offers
    .map((o) => o.remainingQuantity)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const totalRemaining =
    remainingKnown.length > 0 ? remainingKnown.reduce((a, b) => a + b, 0) : null;

  const poster = {
    id: event.id,
    slug: event.slug,
    title: event.title,
    category: event.category,
    // Sin imagen propia, el póster usa la portada del organizador antes que un dibujo genérico.
    image: event.image ?? event.organization?.bannerUrl ?? null,
    bannerImage: event.bannerImage,
    brandName: event.organization?.name ?? null,
    startsAt: event.startsAt,
    posterAspect:
      event.posterAspect ?? event.metadata?.posterAspect ?? undefined,
  };

  const crumbTrail = [
    { name: 'Cartelera', path: '/' },
    ...(event.category
      ? [
          {
            name: categoryLabel(event.category),
            path: `/categoria/${event.category}`,
          },
        ]
      : []),
    { name: event.title },
  ];

  const holdMinutes = holdMinutesFromSeconds(event.holdExpiration);
  const venueMaps =
    event.venue
      ? mapsUrl({
          name: event.venue.name,
          address: event.venue.address,
          city: event.venue.city,
          latitude: event.venue.latitude,
          longitude: event.venue.longitude,
        })
      : null;

  const soldOut =
    event.offers.length > 0 &&
    totalRemaining === 0 &&
    remainingKnown.length === event.offers.length;

  return (
    <>
      <JsonLd data={eventJsonLd(event)} />
      <TrackingPixels tracking={event.storefront?.tracking} />
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <section className={styles.hero}>
          <div className={styles.heroMedia}>
            <EventPosterArt event={poster} size="hero" />
          </div>
          <div className={styles.heroShade} aria-hidden />
          <div className={styles.heroCopy}>
            <Breadcrumbs trail={crumbTrail} tone="dark" />
            <p className={styles.eyebrow}>
              {categoryLabel(event.category, true)}
              {event.organization?.name ? ` · ${event.organization.name}` : ''}
            </p>
            <h1>{event.title}</h1>
            <p className={styles.meta}>
              <time dateTime={event.startsAt}>{fechaDelEvento(event.startsAt, event.endsAt)}</time>
            </p>
            {event.venue && (
              <p className={styles.venue}>
                {venueMaps ? (
                  <a href={venueMaps} target="_blank" rel="noreferrer">
                    {event.venue.name}
                    {event.venue.city ? ` · ${event.venue.city}` : ''}
                  </a>
                ) : (
                  <>
                    {event.venue.name}
                    {event.venue.city ? ` · ${event.venue.city}` : ''}
                  </>
                )}
              </p>
            )}
            <div className={styles.heroCta}>
              {canPurchase && !soldOut ? (
                <a href="#compra" className={styles.cta}>
                  Comprar boletos
                </a>
              ) : (
                <span className={styles.ctaMuted} role="status">
                  {soldOut ? 'Agotado' : saleMessage ?? 'Venta no disponible'}
                </span>
              )}
              {minPrice > 0 && (
                <span className={styles.fromPrice}>{fromPrice(minPrice, currency)}</span>
              )}
              {totalRemaining != null && (
                <AvailabilityBadge remaining={totalRemaining} threshold={40} />
              )}
            </div>
          </div>
        </section>

        <div className={styles.trustWrap}>
          <TrustRow
            items={[
              TRUST_OFFICIAL,
              trustPayment(Boolean(payments?.demo)),
              TRUST_QR,
              trustTransfer(transferAllowed),
            ]}
          />
        </div>

        <div className={styles.shell}>
          <div className={styles.layout}>
            <div className={styles.mainCol}>
              <AbreSola cambio={cambio} conFila={Boolean(event.queueEnabled)} />
              {saleMessage && !canPurchase && (
                <div className={styles.saleBanner} role="status">
                  <strong>{saleMessage}</strong>
                  {opensAt && (
                    <span>
                      {cambio ? 'La venta abre el ' : 'Próximo cambio: '}
                      <time dateTime={opensAt}>{longDateTime(opensAt)}</time>
                      {cambio ? <> · <Faltan cambio={cambio} /></> : null}
                    </span>
                  )}
                </div>
              )}

              {event.offers.length > 0 && (
                <section className={styles.offers} aria-label="Zonas y precios">
                  <h2>Zonas y precios</h2>
                  <p className={styles.sectionLead}>
                    {preciosFinales
                      ? 'Elige una zona para verla en el mapa. El precio es final: ya incluye cargos e impuestos.'
                      : 'Elige una zona para verla en el mapa. Los cargos se suman antes de pagar y los verás desglosados.'}
                  </p>
                  <ZoneOfferButtons
                    offers={event.offers}
                    currency={currency}
                    activeZone={zone}
                    disabled={!canPurchase}
                  />
                </section>
              )}

              <section className={styles.purchase} aria-label="Comprar" id="compra">
                <div className={styles.purchaseHead}>
                  <h2>
                    {soldOut || event.offers.length === 0
                      ? 'Lista de espera'
                      : 'Elige tus boletos'}
                  </h2>
                  {canPurchase && !soldOut && event.offers.length > 0 && (
                    <p className={styles.purchaseLead}>
                      Reserva hasta {holdMinutes} min mientras terminas el pago
                      {minPrice > 0 ? ` · ${fromPrice(minPrice, currency)}` : ''}
                    </p>
                  )}
                </div>

                {event.offers.length === 0 || soldOut ? (
                  <div className={styles.purchaseBody}>
                    <WaitlistSignup eventId={event.id} eventTitle={event.title} />
                  </div>
                ) : (
                  <QueueGate eventId={event.id} enabled={canPurchase && Boolean(event.queueEnabled)}>
                  <EventPurchaseClient
                    eventId={event.id}
                    eventTitle={event.title}
                    slug={event.slug}
                    startsAt={event.startsAt}
                    endsAt={event.endsAt}
                    venueName={event.venue?.name ?? undefined}
                    venueCity={event.venue?.city ?? undefined}
                    mapData={event.seatMap?.snapshotData}
                    offers={event.offers}
                    minPrice={minPrice}
                    preciosFinales={preciosFinales}
                    currency={currency}
                    focusZone={zone ?? null}
                    canPurchase={canPurchase}
                    saleMessage={saleMessage}
                    maxTickets={Math.max(
                      1,
                      Math.min(
                        event.maxTicketsPerOrder ?? 8,
                        event.storefront?.maxPerOrder ?? 8,
                        remainingFromOffers(event.offers) ?? 8,
                      ),
                    )}
                  />
                  </QueueGate>
                )}
              </section>

              {event.description && (
                <section className={styles.about} aria-label="Acerca del evento">
                  <h2>Acerca del evento</h2>
                  <p>{event.description}</p>
                </section>
              )}

              <details className={styles.info} open>
                <summary>Políticas e información</summary>
                <ul>
                  {event.venue && (
                    <li>
                      <strong>Lugar</strong>
                      <span>
                        {[
                          event.venue.name,
                          event.venue.address,
                          event.venue.city,
                          event.venue.state,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        {venueMaps && (
                          <>
                            {' · '}
                            <a href={venueMaps} target="_blank" rel="noreferrer" className={styles.venueLinkInline}>
                              Cómo llegar
                            </a>
                          </>
                        )}
                      </span>
                    </li>
                  )}
                  {event.doorsAt && (
                    <li>
                      <strong>Apertura de puertas</strong>
                      <span>
                        <time dateTime={event.doorsAt}>{timeOfDay(event.doorsAt)}</time>
                      </span>
                    </li>
                  )}
                  {event.rating && (
                    <li>
                      <strong>Clasificación</strong>
                      <span>{event.rating}</span>
                    </li>
                  )}
                  {event.genre && (
                    <li>
                      <strong>Género</strong>
                      <span>{event.genre}</span>
                    </li>
                  )}
                  <li>
                    <strong>Reembolso</strong>
                    <span>
                      {event.refundable === false
                        ? 'No reembolsable'
                        : 'Se devuelve todo menos el cargo por servicio'}
                    </span>
                  </li>
                  <li>
                    <strong>Transferencia</strong>
                    <span>
                      {transferAllowed
                        ? 'Transferencia permitida desde tu cuenta'
                        : 'No transferible'}
                    </span>
                  </li>
                  <li>
                    <strong>Reserva</strong>
                    <span>
                      Los asientos se reservan {holdMinutes} minutos mientras pagas
                    </span>
                  </li>
                  {event.venue?.website && (
                    <li>
                      <strong>Sitio del lugar</strong>
                      <span>
                        <a href={event.venue.website} target="_blank" rel="noreferrer">
                          {event.venue.website.replace(/^https?:\/\//, '')}
                        </a>
                      </span>
                    </li>
                  )}
                </ul>
              </details>
            </div>

            <aside className={styles.rail} aria-label="Resumen de compra">
              <div className={styles.railCard}>
                <div className={styles.railArt}>
                  <EventPosterArt event={poster} size="lg" showDate />
                </div>
                <p className={styles.railTitle}>{event.title}</p>
                <p className={styles.railMeta}>
                  {fechaDelEvento(event.startsAt, event.endsAt)}
                  {event.venue?.name ? (
                    <>
                      <br />
                      {event.venue.name}
                    </>
                  ) : null}
                </p>
                {minPrice > 0 && (
                  <p className={styles.railPrice}>{fromPrice(minPrice, currency)}</p>
                )}
                {canPurchase && !soldOut ? (
                  <a href="#compra" className={`${styles.cta} ${styles.ctaGhost}`}>
                    Ir a comprar
                  </a>
                ) : (
                  <p className={styles.railClosed} role="status">
                    {soldOut ? 'Agotado' : saleMessage ?? 'Venta cerrada'}
                  </p>
                )}
              </div>
            </aside>
          </div>

          {event.storefront?.legalText && (
            <section className={styles.legalTerms} aria-label="Términos del evento">
              <h2>Términos del evento</h2>
              {event.storefront.legalText.split(/\n{2,}/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </section>
          )}

          {related.length > 0 && (
            <section className={styles.related} aria-label="Más eventos">
              <div className={styles.relatedHead}>
                <h2>También te puede interesar</h2>
                <Link href="/" className={styles.relatedMore}>
                  Ver cartelera
                </Link>
              </div>
              <ul className={styles.relatedList}>
                {related.map((e) => (
                  <li key={e.id}>
                    <EventCard event={e} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
