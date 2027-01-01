import Link from 'next/link';
import type { Metadata } from 'next';
import { finalUnitPrices } from '@/lib/final-prices';
import { headers } from 'next/headers';
import { AttractionIcon } from '@/components/AttractionIcon';
import { HeroVideo } from '@/components/HeroVideo';
import { Portada, type EventoDePortada } from '@/components/auto/Portada';
import { JsonLd } from '@/components/storefront/JsonLd';
import { SinFicha } from '@/components/auto/SinFicha';
import { abonosALaVenta } from '@/lib/abonos';
import { ApiError, api, apiCachedSafe, REVALIDATE } from '@/lib/api';
import { FeriaHome } from '@/components/feria/FeriaHome';
import { separarEventos } from '@/lib/boletos-eventos';
import { abreVenta, cambioDeVenta, fetchPaymentConfig, onlineSalesOpen, type VentaDeEvento } from '@/lib/sales';
import type { EventDetail, EventListItem } from '@/lib/storefront-types';
import {
  formatPrice,
  resolveEventConfig,
  type EventConfig,
} from '@/lib/event-config';
import { OG_IMAGE_SIZE, absoluteUrl, eventJsonLd, siteUrlForHost } from '@/lib/seo';
import { basicPage, hasBuiltInHome, loadTenantStorefront, resolveEventConfigForTenant, type PublicStorefront } from '@/lib/tenant-page';
import styles from './page.module.scss';

async function tenantSlug(): Promise<string | null> {
  const headerList = await headers();
  return headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
}

/** Dominio de la tienda que se visita, para lo que leen los buscadores. */
async function dominio(): Promise<string> {
  const h = await headers();
  return siteUrlForHost(h.get('x-forwarded-host') || h.get('host'));
}

async function tenantEvent(): Promise<EventConfig> {
  const slug = await tenantSlug();
  return hasBuiltInHome(slug) ? resolveEventConfig(slug) : resolveEventConfigForTenant(slug);
}

export async function generateMetadata(): Promise<Metadata> {
  const slug = await tenantSlug();
  if (!hasBuiltInHome(slug)) {
    const sf = await loadTenantStorefront(slug as string);
    const seo = sf?.page?.seo;
    if (sf && seo?.title) {
      // El nombre del evento siempre va en el título: es lo que se busca en Google y lo que dice la página de boletos.
      const nombre = sf.facts.eventName;
      const title = seo.title.toLocaleLowerCase('es-MX').includes(nombre.toLocaleLowerCase('es-MX')) ? seo.title : `${nombre} · ${seo.title}`;
      return {
        title: { absolute: title },
        description: seo.description,
        openGraph: { title, description: seo.description, type: 'website', locale: 'es_MX' },
      };
    }
  }
  const event = await tenantEvent();
  const headerList = await headers();
  const ogImage = absoluteUrl(
    event.ogImage,
    siteUrlForHost(headerList.get('x-forwarded-host') || headerList.get('host')),
  );
  return {
    title: `${event.name} ${event.edition} · ${event.venue.city}`,
    description: `${event.tagline}. ${event.scheduleLabel} en ${event.venue.name}, ${event.venue.city}.`,
    openGraph: {
      title: `${event.name} · ${event.edition}`,
      description: event.tagline,
      type: 'website',
      locale: 'es_MX',
      images: ogImage
        ? [
            {
              url: ogImage,
              ...OG_IMAGE_SIZE,
              alt: `${event.name} · ${event.edition}`,
              type: 'image/png',
            },
          ]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${event.name} · ${event.edition}`,
      description: event.tagline,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const slug = await tenantSlug();
  // Tenants dados de alta desde el panel: su ficha (o la vista previa del borrador con ?preview=).
  if (!hasBuiltInHome(slug)) {
    const params = await searchParams;
    const preview = typeof params.preview === 'string' ? params.preview : null;
    const sf = await loadTenantStorefront(slug as string, preview);
    if (sf) {
      const pagos = onlineSalesOpen(await fetchPaymentConfig());
      let sinPublicar = false;
      // Las zonas del recinto (si el evento vende por mapa), sin sus asientos; sin mapa o si falla, la portada sigue igual.
      // En vista previa el evento puede seguir en borrador: la API solo lo enseña con la misma liga (?preview=).
      const seatEvent = sf.facts.eventSlug
        ? await api<EventoDePortada>(
            `/discovery/events/${sf.facts.eventSlug}?lite=1${sf.preview && preview ? `&preview=${encodeURIComponent(preview)}` : ''}`,
          ).catch((e: unknown) => {
            sinPublicar = e instanceof ApiError && e.status === 404;
            return null;
          })
        : null;
      // Evento en borrador: sus boletos aún no existen para el público, así que la portada no ofrece «Comprar».
      const salesOpen = pagos && !sinPublicar && seatEvent?.sale?.canPurchase !== false;
      const priced = await withFinalPrices(sf, seatEvent);
      // El cliente vende más de un evento: la portada presenta el principal y liga a los demás.
      const otros = sf.severalEvents
        ? separarEventos(
            { id: '', title: sf.facts.eventName },
            await api<EventListItem[]>('/discovery/events?limit=100').catch(() => []),
          ).otros
        : [];
      // En vista previa no: esa liga es privada.
      const ficha = seatEvent?.id && !sf.preview ? ({ ...priced.seatEvent, offers: salesOpen ? (priced.seatEvent?.offers ?? []) : [] } as unknown as EventDetail) : null;
      return (
        <>
        {ficha?.startsAt ? <JsonLd data={eventJsonLd(ficha, await dominio())} /> : null}
        <Portada
          sf={{ ...priced.sf, pronto: sinPublicar, abre: abreVenta(seatEvent?.sale), cambio: cambioDeVenta(seatEvent?.id, seatEvent?.sale) }}
          page={sf.page ?? basicPage(sf)}
          salesOpen={salesOpen}
          seatEvent={priced.seatEvent}
          preview={preview}
          otros={otros}
          abonos={sf.preview ? [] : await abonosALaVenta()}
        />
        </>
      );
    }
  }
  const event = await tenantEvent();
  if (event.brand === 'auto') return <SinFicha name={event.name} />;
  if (event.brand === 'feria') {
    const salesOpen = onlineSalesOpen(await fetchPaymentConfig());
    // El precio de la portada sale del inventario real (como en /boletos); el del código queda de respaldo.
    const live = await apiCachedSafe<{
      id?: string;
      sale?: VentaDeEvento | null;
      offers?: { id?: string; zone?: string; name?: string; basePrice?: string | number }[];
    }>(`/discovery/events/${event.slug}`, REVALIDATE.event);
    // Precio final (con cargo por servicio) también en la portada: el mismo número que en /boletos y en el pago.
    const offers = live?.offers ?? [];
    const finals = await finalUnitPrices(
      live?.id,
      offers.map((o) => o.id).filter((id): id is string => Boolean(id)),
    );
    const priced = offers.map((o) => (o.id && finals.has(o.id) ? { ...o, basePrice: finals.get(o.id)!.total } : o));
    // Con pasarela lista pero la venta en línea aún sin abrir (fecha o fase), la portada no promete «Comprar».
    const saleState = live?.sale ?? null;
    const open = salesOpen && saleState?.canPurchase !== false;
    return (
      <>
        {/* Para los buscadores: qué es, cuándo y dónde. El precio se anuncia solo con la venta abierta. */}
        {live?.id ? <JsonLd data={eventJsonLd({ ...live, offers: open ? priced : [] } as EventDetail, await dominio())} /> : null}
        <FeriaHome event={withLivePrices(event, priced)} salesOpen={open} abre={salesOpen ? abreVenta(saleState) : ''} cambio={salesOpen ? cambioDeVenta(live?.id, saleState) : null} />
      </>
    );
  }

  return (
    <div className={styles.root} data-brand={event.brand}>
      <a className={styles.skipLink} href="#boletos">
        Saltar a boletos
      </a>

      <Hero event={event} />

      <main>
        <Attractions event={event} />
        <Tickets event={event} />
        <PracticalInfo event={event} />
      </main>
    </div>
  );
}

/**
 * Hero full-bleed: video limpio (desktop 16:9 / móvil 9:16) + tipografía y
 * CTAs en HTML para que siempre sean clicables y legibles.
 */
function Hero({ event }: { event: EventConfig }) {
  const isTerror = event.brand === 'terror';
  return (
    <header className={styles.hero}>
      <div className={styles.heroMedia} aria-hidden>
        {isTerror ? (
          <div className={styles.heroAtmosphere} />
        ) : (
          <HeroVideo
            className={styles.heroVideo}
            label={`${event.name} ${event.edition}`}
          />
        )}
        <div className={styles.heroScrim} />
      </div>

      <div className={styles.heroCopy}>
        <p className={styles.heroEyebrow}>
          <span className={styles.heroEdition}>{event.edition}</span>
          <span className={styles.heroCity}>{event.venue.city}</span>
        </p>

        <div className={styles.heroBrand}>
          {event.brand === 'pumpkin' ? (
            <>
              <BrandPumpkin />
              <p className={styles.heroScript}>Pumpkin</p>
              <p className={styles.heroZone}>zone</p>
            </>
          ) : (
            <>
              <p className={styles.heroScript} aria-hidden>
                Casa del
              </p>
              <h1 className={styles.heroZone}>
                <span className={styles.srOnly}>Casa del </span>
                Terror
              </h1>
            </>
          )}
        </div>

        {isTerror ? (
          <p className={styles.heroTagline}>{event.tagline}</p>
        ) : (
          <h1 className={styles.heroYear}>
            <span aria-hidden className={styles.yearSpark} />
            2026
            <span aria-hidden className={styles.yearSpark} />
          </h1>
        )}

        <p className={styles.heroIntro}>{event.intro}</p>

        <dl className={styles.heroMeta}>
          <div>
            <dt>Fechas</dt>
            <dd>{event.scheduleLabel}</dd>
          </div>
          <div>
            <dt>{isTerror ? 'Turnos' : 'Horario'}</dt>
            <dd>{event.hoursLabel}</dd>
          </div>
          <div>
            <dt>Sede</dt>
            <dd>{event.venue.name}</dd>
          </div>
        </dl>

        <div className={styles.heroCtas}>
          <Link href="/boletos" className={styles.ctaPrimary}>
            {isTerror ? 'Reservar turno' : 'Comprar boletos'}
          </Link>
          <a
            href={event.venue.mapsUrl}
            target="_blank"
            rel="noreferrer noopener"
            className={styles.ctaGhost}
          >
            Cómo llegar
            <span aria-hidden>→</span>
          </a>
        </div>
      </div>
    </header>
  );
}

function BrandPumpkin() {
  return (
    <svg
      className={styles.brandMark}
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden
    >
      <path
        d="M18 8c-1-2.4.4-4.4 2.8-5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <ellipse cx="18" cy="21" rx="13" ry="11" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M11 20.5l4-2.4.6 3.4-4.6.6zm14 0l-4-2.4-.6 3.4 4.6.6z"
        fill="currentColor"
      />
      <path
        d="M12 25c2 2.6 10 2.6 12 0-1 .5-2.4.4-3.1-.4-.8.9-2.2.9-3 .1-.8.8-2.2.8-3-.1-.7.8-2.1.9-2.9.4z"
        fill="currentColor"
      />
    </svg>
  );
}

function Attractions({ event }: { event: EventConfig }) {
  const pumpkinCopy = event.brand === 'pumpkin';
  return (
    <section id="atracciones" className={styles.attractions} aria-labelledby="atracciones-h">
      <div className={styles.shell}>
        <SectionHead
          id="atracciones-h"
          kicker={pumpkinCopy ? 'Qué vas a encontrar' : 'La experiencia'}
          title={
            pumpkinCopy
              ? 'Ocho razones para quedarte hasta que apaguen las luces'
              : 'Cómo funciona tu turno'
          }
        />

        <ul className={styles.attractionGrid}>
          {event.attractions.map((item) => (
            <li key={item.id} className={styles.attractionCard}>
              <span className={styles.attractionIcon}>
                <AttractionIcon name={item.icon} />
              </span>
              <h3>{item.name}</h3>
              <p>{item.blurb}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Tickets({ event }: { event: EventConfig }) {
  const pumpkinCopy = event.brand === 'pumpkin';
  const terror = !pumpkinCopy;
  return (
    <section id="boletos" className={styles.tickets} aria-labelledby="boletos-h">
      <div className={styles.shell}>
        <SectionHead
          id="boletos-h"
          kicker={terror ? 'Compra por horario' : 'Boletos'}
          title={pumpkinCopy ? 'Un boleto, todo el festival' : 'General por turno'}
          note={
            pumpkinCopy
              ? 'Entrada general para todas las edades. Pasaje Siniestro, talleres de tallado y juegos mecánicos se pagan dentro del festival.'
              : '1) Elige fecha  2) Elige hora  3) Reserva y paga. Cupo limitado · acceso con QR.'
          }
        />

        <ul className={styles.tierGrid}>
          {event.tickets.map((tier) => (
            <li
              key={tier.id}
              className={`${styles.tier} ${tier.featured ? styles.tierFeatured : ''}`}
            >
              {tier.featured && (
                <span className={styles.tierFlag}>
                  {terror ? 'Por turno' : 'El más elegido'}
                </span>
              )}

              <h3 className={styles.tierName}>{tier.name}</h3>
              <p className={styles.tierPrice}>
                {formatPrice(tier.price)}
                <span className={styles.tierPer}>por persona</span>
              </p>
              <p className={styles.tierBlurb}>{tier.blurb}</p>

              <ul className={styles.perks}>
                {tier.perks.map((perk) => (
                  <li key={perk}>
                    <Check />
                    {perk}
                  </li>
                ))}
              </ul>

              <Link
                href="/boletos"
                className={tier.featured ? styles.tierCtaPrimary : styles.tierCta}
                aria-label={
                  terror ? `Reservar turno · ${tier.name}` : `Comprar ${tier.name}`
                }
              >
                {terror ? 'Reservar turno' : 'Comprar'}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function PracticalInfo({ event }: { event: EventConfig }) {
  return (
    <section className={styles.info} aria-labelledby="info-h">
      <div className={`${styles.shell} ${styles.infoGrid}`}>
        <div>
          <SectionHead id="info-h" kicker="Antes de venir" title="Lo práctico" />
          <dl className={styles.infoList}>
            <div>
              <dt>Dónde</dt>
              <dd>
                {event.venue.name}
                <br />
                {event.venue.city}, {event.venue.state}
              </dd>
            </div>
            <div>
              <dt>Cuándo</dt>
              <dd>
                {event.scheduleLabel}
                <br />
                {event.hoursLabel}
              </dd>
            </div>
            {event.producers.length > 0 && (
              <div>
                <dt>Producen</dt>
                <dd>{event.producers.join(' · ')}</dd>
              </div>
            )}
          </dl>
        </div>

        <aside className={styles.notice}>
          <span className={styles.noticeTag}>Aviso oficial</span>
          <p>{event.venue.exclusivityNote}</p>
          <a href={event.venue.mapsUrl} target="_blank" rel="noreferrer noopener">
            Ver la sede en el mapa →
          </a>
        </aside>
      </div>
    </section>
  );
}

function SectionHead({
  id,
  kicker,
  title,
  note,
}: {
  id: string;
  kicker: string;
  title: string;
  note?: string;
}) {
  return (
    <div className={styles.sectionHead}>
      <p className={styles.kicker}>{kicker}</p>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {note && <p className={styles.sectionNote}>{note}</p>}
    </div>
  );
}

function Check() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/**
 * Precio final (con cargo por servicio) desde la portada: el mismo número que en /boletos y en el pago. Si la API de
 * precios no contesta, queda el precio base y el desglose sale en la compra, como antes.
 */
async function withFinalPrices(
  sf: PublicStorefront,
  seatEvent: EventoDePortada | null,
): Promise<{ sf: PublicStorefront; seatEvent: EventoDePortada | null }> {
  const offers = seatEvent?.offers ?? [];
  const finals = await finalUnitPrices(
    seatEvent?.id,
    offers.map((o) => o.id),
  );
  if (!seatEvent || !finals.size) return { sf, seatEvent };
  const byZone = new Map(offers.map((o) => [o.zone, finals.get(o.id)?.total]));
  return {
    sf: { ...sf, facts: { ...sf.facts, offers: sf.facts.offers.map((o) => ({ ...o, price: byZone.get(o.zone) ?? o.price })) } },
    seatEvent: { ...seatEvent, offers: offers.map((o) => ({ ...o, basePrice: finals.get(o.id)?.total ?? o.basePrice })) },
  };
}

/** Cambia el precio de cada boleto de la portada por el de su zona en el API (por zona o por nombre). */
function withLivePrices(
  event: EventConfig,
  offers: { zone?: string; name?: string; basePrice?: string | number }[],
): EventConfig {
  if (!offers.length) return event;
  const norm = (v?: string | null) => (v ?? '').trim().toLowerCase();
  return {
    ...event,
    tickets: event.tickets.map((t) => {
      const match =
        offers.find((o) => norm(o.zone) === norm(t.zone) || norm(o.zone) === norm(t.id)) ??
        offers.find((o) => norm(o.name) === norm(t.name)) ??
        (offers.length === 1 ? offers[0] : undefined);
      const price = Number(match?.basePrice);
      return Number.isFinite(price) && price > 0 ? { ...t, price } : t;
    }),
  };
}
