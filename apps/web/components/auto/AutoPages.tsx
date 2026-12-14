import Link from 'next/link';
import type { ReactNode } from 'react';
import { EMPTY_PAGE_INFO, type AutoIcon as IconName, type PageImageRef, type PageInfo, type StorefrontPage } from '@boletera/shared';
import { formatPrice } from '@/lib/event-config';
import { scheduleLabel, showtimesLabel, type PublicStorefront } from '@/lib/tenant-page';
import { AutoIcon } from './AutoIcon';
import { Band, Gallery, Lineup, MotifLayer } from './AutoExtras';
import { Highlights, Schedule, Stats } from './AutoHome';
import { AutoRoot, autoScene, type AutoRouteKey } from './AutoRoot';
import { MapArt, SceneGlyph } from './AutoScenes';
import base from './AutoHome.module.scss';
import styles from './AutoPages.module.scss';
import { bankShot, photoSrcSet, SIZES } from './photo';

/**
 * Rutas interiores del sitio de un evento: «El evento», «Cómo llegar» y «Preguntas».
 *
 * Adam, 14-12-2026: «no debe ser una landing page… multi ruta». La portada resume y vende; aquí va
 * la información completa. Lo escribe la IA en `page.info`; si la ficha es de antes o no hay ficha,
 * cada ruta sale con lo que la base sabe y con las verdades de la boletera, nunca vacía.
 */
type Props = {
  sf: PublicStorefront;
  page: StorefrontPage;
  salesOpen: boolean;
  preview?: string | null;
};

const WEEKDAY = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'UTC',
  weekday: 'short',
});

function infoOf(page: StorefrontPage): PageInfo {
  return page.info ?? EMPTY_PAGE_INFO;
}

function freePhoto(sf: PublicStorefront, page: StorefrontPage, skip = 0): { src: string; alt: string } | null {
  const used = new Set(
    [page.hero.image, ...page.sections.map((x) => (x as { image?: PageImageRef | null }).image ?? null)]
      .filter((r): r is PageImageRef => Boolean(r))
      .map((r) => r.asset),
  );
  const keys = Object.keys(sf.assets)
    .filter((k) => k.startsWith('photo:'))
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  const pick = [...keys.filter((k) => !used.has(k)), ...keys.filter((k) => used.has(k))][skip];
  return pick ? { src: sf.assets[pick], alt: `Ambiente de ${sf.facts.eventName}` } : null;
}

/** Cabecera de ruta: franja de la marca con el título, una línea y el dibujo chico del evento. */
function PageHead({
  sf,
  page,
  eyebrow,
  title,
  lead,
}: {
  sf: PublicStorefront;
  page: StorefrontPage;
  eyebrow: string;
  title: string;
  lead: string;
}) {
  const motif = page.theme.motif ?? 'ninguno';
  return (
    <header className={styles.head}>
      <MotifLayer motif={motif === 'ninguno' ? 'rayos' : motif} seed={17} />
      <div className={`${base.shell} ${styles.headInner}`}>
        <div>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h1 className={styles.headTitle}>{title}</h1>
          {lead ? <p className={styles.headLead}>{lead}</p> : null}
        </div>
        <span className={styles.headGlyph} aria-hidden="true">
          <SceneGlyph scene={autoScene(sf, page)} />
        </span>
      </div>
    </header>
  );
}

/** Cierre común: el botón de boletos y la liga a la ruta que sigue. */
function PageCta({ sf, salesOpen, next }: { sf: PublicStorefront; salesOpen: boolean; next: { href: string; label: string } }) {
  const main = sf.facts.offers.find((o) => o.available) ?? null;
  const place = sf.facts.venue ? `${sf.facts.venue.name}, ${sf.facts.venue.city}` : '';
  return (
    <section className={styles.cta} aria-label="Boletos">
      <div className={`${base.shell} ${styles.ctaInner}`}>
        <div>
          <h2 className={`${base.h2} ${styles.ctaTitle}`}>{salesOpen ? 'Aparta tu lugar' : 'Conoce los boletos'}</h2>
          <p className={styles.ctaMeta}>
            {[scheduleLabel(sf.facts.startsAt, sf.facts.endsAt, sf.facts.showtimes), place].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className={styles.ctaBtns}>
          <Link href="/boletos" className={base.ctaPrimary}>
            {main ? `${salesOpen ? 'Comprar' : 'Ver boletos'} · ${formatPrice(main.price)}` : 'Ver boletos'}
          </Link>
          <Link href={next.href} className={base.ctaGhost}>
            {next.label} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

function Frame({ sf, page, salesOpen, preview, active, children }: Props & { active: AutoRouteKey; children: ReactNode }) {
  return (
    <AutoRoot sf={sf} page={page} salesOpen={salesOpen} active={active} preview={preview}>
      <main>{children}</main>
    </AutoRoot>
  );
}

function withPreview(href: string, preview?: string | null): string {
  return preview ? `${href}?preview=${encodeURIComponent(preview)}` : href;
}

/** Etiqueta chica sobre cada título (como en el sitio de ExperienceBT): ordena la lectura de rutas largas. */
function Kicker({ children }: { children: ReactNode }) {
  return <p className={styles.kicker}>{children}</p>;
}

const MONTH = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' });

/** Cifras ciertas que la base siempre sabe (si la IA no dio 3 o más). */
function factStats(sf: PublicStorefront): { value: string; label: string }[] {
  const { facts } = sf;
  const out: { value: string; label: string }[] = [];
  if (facts.startsAt) {
    const d = new Date(facts.startsAt);
    out.push({ value: `${d.getUTCDate()} ${MONTH.format(d).replace('.', '')}`, label: String(d.getUTCFullYear()) });
  }
  const times = facts.showtimes ?? [];
  if (times.length) out.push({ value: String(times.length), label: times.length > 1 ? 'funciones' : 'función' });
  const open = facts.offers.filter((o) => o.available);
  if (open.length) out.push({ value: formatPrice(Math.min(...open.map((o) => o.price))), label: 'boleto desde' });
  if (facts.offers.length > 1) out.push({ value: String(facts.offers.length), label: 'tipos de boleto' });
  if (out.length < 4) out.push({ value: 'QR', label: 'boleto en tu celular' });
  return out.slice(0, 4);
}

// ---------------------------------------------------------------- El evento

export function AutoEventPage({ sf, page, salesOpen, preview = null }: Props) {
  const { facts } = sf;
  const info = infoOf(page);
  const scene = autoScene(sf, page);
  const about = info.about.length ? info.about : [page.hero.intro].filter(Boolean);
  // Fotos libres del cliente primero; si faltan, ambientes del banco propio (cada una una sola vez).
  const own = freePhoto(sf, page);
  const photo = own ?? bankShot(scene, 1);
  const photo2 = (own ? freePhoto(sf, page, 1) : null) ?? bankShot(scene, 2);
  const times = facts.showtimes ?? [];
  // Programa: el de la IA o, si no hay, las funciones que la base sí sabe.
  const ordinal = ['Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta'];
  const program = info.program.length
    ? info.program
    : times.map((t, i) => ({
        time: showtimesLabel([t]),
        title: times.length > 1 ? `${ordinal[i] ?? `${i + 1}.ª`} función` : 'Empieza el evento',
        detail: facts.venue ? `En ${facts.venue.name}. Llega con tiempo para entrar sin prisa.` : 'Llega con tiempo para entrar sin prisa.',
      }));
  const quick: { icon: IconName; label: string; value: string }[] = [
    {
      icon: 'calendar',
      label: 'Cuándo',
      value: scheduleLabel(facts.startsAt, facts.endsAt, facts.showtimes),
    },
    ...(facts.venue
      ? [
          {
            icon: 'pin' as const,
            label: 'Dónde',
            value: `${facts.venue.name}, ${facts.venue.city}`,
          },
        ]
      : []),
    ...(info.audience ? [{ icon: 'family' as const, label: 'Para quién', value: info.audience }] : []),
    ...(facts.offers.some((o) => o.available)
      ? [
          {
            icon: 'ticket' as const,
            label: 'Boletos',
            value: `Desde ${formatPrice(Math.min(...facts.offers.filter((o) => o.available).map((o) => o.price)))}`,
          },
        ]
      : []),
  ];
  const dayLabel = (iso: string) => {
    const d = new Date(`${iso}T12:00:00Z`);
    return `${WEEKDAY.format(d).replace('.', '')} ${d.getUTCDate()}`;
  };
  const photos = Object.keys(sf.assets)
    .filter((k) => k.startsWith('photo:'))
    .map((k) => sf.assets[k]);
  const stats = info.stats.length >= 3 ? info.stats : factStats(sf);
  const band = page.sections.find((s) => s.type === 'band');
  const bandShot = bankShot(scene, 3);
  const bandImg =
    band && band.type === 'band' && band.image && sf.assets[band.image.asset]
      ? { src: sf.assets[band.image.asset], ref: band.image }
      : { src: bandShot.src, ref: { asset: 'banco', alt: bandShot.alt } };
  const offers = facts.offers.slice(0, 4);
  const host = info.host;
  const hostName = sf.brand.name || facts.orgName;
  // Alterna fondos sin dos iguales seguidos: si hay «Quién lo presenta» (suave), lo que sigue empieza en blanco.
  let tone = host ? 1 : 0;
  const nextTone = () => (tone++ % 2 === 0 ? base.toneSoft : base.toneBase);
  return (
    <Frame sf={sf} page={page} salesOpen={salesOpen} preview={preview} active="evento">
      <PageHead
        sf={sf}
        page={page}
        eyebrow="El evento"
        title={[page.hero.titleLight, page.hero.titleBold].filter(Boolean).join(' ')}
        lead={facts.eventName}
      />
      <Stats s={{ type: 'stats', id: 'en-numeros', items: stats, note: '' }} />

      <section className={base.block} aria-labelledby="acerca-h">
        <div className={`${base.shell} ${styles.aboutGrid}`}>
          <div>
            <Kicker>El show</Kicker>
            <h2 id="acerca-h" className={base.h2}>
              De qué se trata
            </h2>
            {about.map((p, i) => (
              <div key={p}>
                <p className={styles.para}>{p}</p>
                {i === 0 ? (
                  <figure className={`${styles.aboutArt} ${styles.aboutArtPhone}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.src} srcSet={photoSrcSet(photo.src)} sizes={SIZES.cover} alt={photo.alt} width={1440} height={960} loading="eager" decoding="async" />
                  </figure>
                ) : null}
              </div>
            ))}
            <ul className={styles.quick}>
              {quick.map((q) => (
                <li key={q.label}>
                  <span className={base.factIcon}>
                    <AutoIcon name={q.icon} />
                  </span>
                  <span>
                    <small>{q.label}</small>
                    <strong>{q.value}</strong>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <figure className={`${styles.aboutArt} ${styles.aboutArtWide}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.src} srcSet={photoSrcSet(photo.src)} sizes={SIZES.cover} alt={photo.alt} width={1440} height={960} loading="eager" decoding="async" />
          </figure>
        </div>
      </section>

      {host ? (
        <section className={`${base.block} ${base.toneSoft}`} aria-labelledby="host-h">
          <div className={`${base.shell} ${styles.hostGrid}`}>
            <span className={styles.hostMark} aria-hidden="true">
              {sf.brand.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sf.brand.logoUrl} alt="" width={160} height={160} />
              ) : (
                <SceneGlyph scene={scene} />
              )}
            </span>
            <div>
              <Kicker>Quién lo presenta</Kicker>
              <h2 id="host-h" className={base.h2}>
                {hostName}
              </h2>
              <p className={styles.para}>{host}</p>
            </div>
          </div>
        </section>
      ) : null}

      {page.sections.map((s) => {
        switch (s.type) {
          case 'highlights':
            return <Highlights key={s.id} s={s} tone={nextTone()} />;
          case 'lineup':
            return <Lineup key={s.id} s={s} dayLabel={dayLabel} />;
          case 'schedule':
            return <Schedule key={s.id} s={s} facts={sf} tone={nextTone()} />;
          case 'gallery':
            return photos.length >= 3 ? <Gallery key={s.id} s={s} photos={photos} eventName={facts.eventName} /> : null;
          default:
            return null;
        }
      })}

      {program.length ? (
        <section className={`${base.block} ${nextTone()}`} aria-labelledby="programa-h">
          <div className={base.shell}>
            <Kicker>Programa</Kicker>
            <h2 id="programa-h" className={base.h2}>
              Así va el día
            </h2>
            <div className={styles.dayGrid}>
              <ol className={styles.timeline}>
                {program.map((p, i) => (
                  <li key={`${p.time}-${p.title}-${i}`}>
                    <span className={styles.time}>{p.time || `Paso ${i + 1}`}</span>
                    <div>
                      <h3>{p.title}</h3>
                      {p.detail ? <p>{p.detail}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
              <figure className={styles.dayArt}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo2.src} srcSet={photoSrcSet(photo2.src)} sizes={SIZES.cover} alt={photo2.alt} width={1440} height={960} loading="lazy" decoding="async" />
              </figure>
            </div>
          </div>
        </section>
      ) : null}

      {band && band.type === 'band' ? <Band s={band} image={bandImg} art={{ scene, crowd: false }} /> : null}

      {offers.length ? (
        <section className={`${base.block} ${band ? base.toneBase : nextTone()}`} aria-labelledby="precios-h">
          <div className={base.shell}>
            <Kicker>Boletos</Kicker>
            <h2 id="precios-h" className={base.h2}>
              Elige tu boleto
            </h2>
            <ul className={styles.offers} data-count={offers.length}>
              {offers.map((o) => (
                <li key={`${o.zone}-${o.name}`} data-off={o.available ? undefined : ''}>
                  <span className={base.factIcon}>
                    <AutoIcon name={/ni[ñn]|infant/i.test(o.name) ? 'kids' : /vip|prefer|oro/i.test(o.name) ? 'star' : 'ticket'} />
                  </span>
                  <h3>{o.name}</h3>
                  <p className={styles.offerPrice}>{formatPrice(o.price)}</p>
                  <p>{o.description || (o.available ? 'Entrada con código QR a tu correo.' : 'Agotado por ahora.')}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <PageCta sf={sf} salesOpen={salesOpen} next={{ href: withPreview('/como-llegar', preview), label: 'Cómo llegar' }} />
    </Frame>
  );
}

// ---------------------------------------------------------------- Cómo llegar

const TRANSPORT_ICON: [RegExp, IconName][] = [
  [/estacion|parking/i, 'parking'],
  [/auto|coche|carro|manej/i, 'car'],
  [/taxi|uber|didi|app/i, 'car'],
  [/cami[oó]n|metro|ruta|transporte|tren|bus/i, 'bus'],
  [/pie|caminando|bici/i, 'pin'],
];

const RULE_ICON: [RegExp, IconName][] = [
  [/qr|c[oó]digo|boleto/i, 'ticket'],
  [/llega|hora|minutos|fila|puerta/i, 'clock'],
  [/ni[ñn]|menor|famil|edad/i, 'family'],
  [/estacion/i, 'parking'],
];

/** Reglas ciertas en cualquier evento de la boletera: se suman a las del evento, nunca las reemplazan. */
const BASE_RULES = [
  'Muestra tu código QR desde el celular; no hace falta imprimirlo.',
  'Cada código QR entra una sola vez: no compartas capturas de tu boleto.',
  'Llega con tiempo: las filas crecen cerca de la hora de inicio.',
];

const SERVICE_ICON: [RegExp, IconName][] = [
  [/accesib|silla|rampa/i, 'accessible'],
  [/comida|aliment|snack|dulce/i, 'food'],
  [/bebida|agua|refresco/i, 'drink'],
  [/estacion/i, 'parking'],
  [/foto/i, 'camera'],
  [/guardarropa|paquet|tienda|souvenir/i, 'store'],
  [/mascota/i, 'pet'],
  [/ni[ñn]|famil|lactan|pañal/i, 'family'],
  [/seguridad|m[eé]dic|primeros/i, 'shield'],
];

export function AutoArrivePage({ sf, page, salesOpen, preview = null }: Props) {
  const { facts } = sf;
  const info = infoOf(page);
  const arrive = page.sections.find((s) => s.type === 'arrive');
  const a = arrive && arrive.type === 'arrive' ? arrive : null;
  const v = facts.venue;
  const mapQuery = v && v.name && !/por anunciar/i.test(v.name) ? [v.name, v.address, v.city, v.state].filter(Boolean).join(', ') : '';
  const mapHref = v?.mapsUrl || (mapQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}` : '');
  const photo = a?.image && sf.assets[a.image.asset] ? { src: sf.assets[a.image.asset], alt: a.image.alt } : null;
  const transport = info.transport.length
    ? info.transport
    : [
        ...(a?.transport ? [{ title: 'Cómo llegar', detail: a.transport }] : []),
        {
          title: 'Ubica la sede',
          detail: 'Abre el mapa desde tu celular y sigue la ruta hasta la entrada principal.',
        },
        {
          title: 'Llega con margen',
          detail: 'Calcula al menos 30 minutos antes de la hora de inicio para estacionarte y entrar sin prisa.',
        },
      ];
  const rules = [
    ...info.rules,
    ...BASE_RULES.filter((r) => !info.rules.some((x) => x.toLowerCase().includes('qr') && r.toLowerCase().includes('qr'))),
  ].slice(0, 8);
  const times = showtimesLabel(facts.showtimes ?? []);
  const doorShot = freePhoto(sf, page, 1) ?? bankShot(autoScene(sf, page), 4);
  const steps: { icon: IconName; title: string; detail: string }[] = [
    { icon: 'ticket', title: 'Compra en línea', detail: 'Elige tu boleto y paga aquí mismo, en el sitio oficial del evento.' },
    { icon: 'qr', title: 'Recibe tu QR', detail: 'Llega a tu correo al confirmarse el pago y queda guardado en tu cuenta.' },
    { icon: 'clock', title: 'Llega con margen', detail: a?.hours || 'Calcula 30 minutos antes de la hora de inicio.' },
    { icon: 'shield', title: 'Muestra tu QR', detail: 'Desde el celular, con el brillo arriba. Cada código entra una vez.' },
  ];
  return (
    <Frame sf={sf} page={page} salesOpen={salesOpen} preview={preview} active="llegar">
      <PageHead
        sf={sf}
        page={page}
        eyebrow="Cómo llegar"
        title={v?.name ?? 'Sede por anunciar'}
        lead={v ? [v.address, v.city, v.state].filter(Boolean).join(', ') : 'En cuanto se confirme la sede la verás aquí.'}
      />

      <section className={base.block} aria-labelledby="sede-h">
        <div className={`${base.shell} ${styles.venueGrid}`}>
          <figure className={styles.venueMap}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photo.src}
                srcSet={photoSrcSet(photo.src)}
                sizes={SIZES.cover}
                alt={photo.alt}
                width={1440}
                height={960}
                decoding="async"
              />
            ) : (
              <MapArt />
            )}
          </figure>
          <div>
            <Kicker>Dónde</Kicker>
            <h2 id="sede-h" className={base.h2}>
              La sede
            </h2>
            <ul className={base.arriveList}>
              <li>
                <span className={base.factIcon}>
                  <AutoIcon name="pin" />
                </span>
                <span>
                  <strong>{v?.name ?? 'Sede por anunciar'}</strong>
                  {v ? [v.address, v.city].filter(Boolean).join(', ') : null}
                </span>
              </li>
              <li>
                <span className={base.factIcon}>
                  <AutoIcon name="calendar" />
                </span>
                <span>
                  <strong>{scheduleLabel(facts.startsAt, facts.endsAt)}</strong>
                  {times ? ((facts.showtimes ?? []).length > 1 ? `Funciones: ${times}` : `Empieza a las ${times}`) : null}
                </span>
              </li>
              {a?.hours ? (
                <li>
                  <span className={base.factIcon}>
                    <AutoIcon name="clock" />
                  </span>
                  <span>
                    <strong>{a.hours}</strong>
                  </span>
                </li>
              ) : null}
            </ul>
            {mapHref ? (
              <a className={base.ctaPrimary} href={mapHref} target="_blank" rel="noreferrer noopener">
                Abrir en el mapa <span aria-hidden="true">→</span>
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <section className={`${base.block} ${base.toneSoft}`} aria-labelledby="pasos-h">
        <div className={base.shell}>
          <Kicker>Tu llegada</Kicker>
          <h2 id="pasos-h" className={base.h2}>
            De la compra a la puerta
          </h2>
          <ol className={styles.steps}>
            {steps.map((st, i) => (
              <li key={st.title}>
                <span className={styles.stepNum}>{String(i + 1).padStart(2, '0')}</span>
                <span className={base.factIcon}>
                  <AutoIcon name={st.icon} />
                </span>
                <h3>{st.title}</h3>
                <p>{st.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={base.block} aria-labelledby="rutas-h">
        <div className={base.shell}>
          <Kicker>Transporte</Kicker>
          <h2 id="rutas-h" className={base.h2}>
            Formas de llegar
          </h2>
          <ul className={styles.cards} data-count={transport.length}>
            {transport.map((t) => (
              <li key={t.title}>
                <span className={base.factIcon}>
                  <AutoIcon name={TRANSPORT_ICON.find(([re]) => re.test(t.title))?.[1] ?? 'pin'} />
                </span>
                <h3>{t.title}</h3>
                <p>{t.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {info.services.length ? (
        <section className={`${base.block} ${base.toneSoft}`} aria-labelledby="servicios-h">
          <div className={base.shell}>
            <Kicker>En la sede</Kicker>
            <h2 id="servicios-h" className={base.h2}>
              Servicios
            </h2>
            <ul className={styles.services} data-count={info.services.length}>
              {info.services.map((sv) => (
                <li key={sv.title}>
                  <span className={base.factIcon}>
                    <AutoIcon name={SERVICE_ICON.find(([re]) => re.test(`${sv.title} ${sv.detail}`))?.[1] ?? 'sparkle'} />
                  </span>
                  <h3>{sv.title}</h3>
                  <p>{sv.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className={`${base.block} ${info.services.length ? base.toneBase : base.toneSoft}`} aria-labelledby="reglas-h">
        <div className={`${base.shell} ${styles.rulesGrid}`}>
          <div>
            <Kicker>Acceso</Kicker>
            <h2 id="reglas-h" className={base.h2}>
              Antes de entrar
            </h2>
            <p className={base.lead}>Lo que conviene saber para que la entrada sea rápida.</p>
            <figure className={styles.rulesArt}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={doorShot.src} srcSet={photoSrcSet(doorShot.src)} sizes={SIZES.cover} alt={doorShot.alt} width={1440} height={960} loading="lazy" decoding="async" />
            </figure>
          </div>
          <ul className={styles.rules}>
            {rules.map((r) => (
              <li key={r}>
                <span className={base.factIcon} aria-hidden="true">
                  <AutoIcon name={RULE_ICON.find(([re]) => re.test(r))?.[1] ?? 'shield'} />
                </span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PageCta
        sf={sf}
        salesOpen={salesOpen}
        next={{
          href: withPreview('/preguntas', preview),
          label: 'Preguntas frecuentes',
        }}
      />
    </Frame>
  );
}

// ---------------------------------------------------------------- Preguntas

/** Preguntas de la compra: valen para cualquier evento de la boletera (no las escribe la IA). */
const BUY_FAQ: { q: string; a: ReactNode }[] = [
  {
    q: '¿Cómo recibo mis boletos?',
    a: 'Llegan a tu correo en cuanto se confirma el pago, con un código QR por boleto. También los ves en tu cuenta.',
  },
  {
    q: '¿Tengo que imprimirlos?',
    a: 'No. Muestra el código QR desde tu celular en la entrada; súbele el brillo a la pantalla.',
  },
  {
    q: '¿Puedo usar el mismo QR dos veces?',
    a: 'No. Cada código QR entra una sola vez. Si compartes una captura, entra quien llegue primero.',
  },
  {
    q: '¿Puedo pasarle un boleto a otra persona?',
    a: (
      <>
        Sí. Entra a <Link href="/cuenta">tu cuenta</Link>, abre la orden y transfiere el boleto a quien lo va a usar.
      </>
    ),
  },
  {
    q: '¿Me dan factura?',
    a: (
      <>
        Sí. Pídela desde <Link href="/cuenta">tu cuenta</Link>, en la orden de tu compra.
      </>
    ),
  },
  {
    q: '¿No me llegó el correo?',
    a: (
      <>
        Revisa la carpeta de correo no deseado. Si no está, entra a <Link href="/cuenta">tu cuenta</Link> con el mismo correo de la compra:
        ahí están tus boletos.
      </>
    ),
  },
];

const HELP: { href: string; icon: IconName; title: string; detail: string }[] = [
  { href: '/cuenta', icon: 'qr', title: 'Mis boletos', detail: 'Tus códigos QR, facturas y transferencias.' },
  { href: '/boletos', icon: 'ticket', title: 'Comprar boletos', detail: 'Precios, zonas y funciones disponibles.' },
  { href: '/como-llegar', icon: 'pin', title: 'Cómo llegar', detail: 'Sede, transporte y reglas de entrada.' },
  { href: '/ayuda', icon: 'info', title: 'Centro de ayuda', detail: 'Pagos, cambios y problemas con tu compra.' },
];

export function AutoFaqPage({ sf, page, salesOpen, preview = null }: Props) {
  const info = infoOf(page);
  const arrive = page.sections.find((s) => s.type === 'arrive');
  const a = arrive && arrive.type === 'arrive' ? arrive : null;
  const eventFaq = [...(a?.faq ?? []), ...info.faq];
  const group = (id: string, title: string, lead: string, items: { q: string; a: ReactNode }[], tone: string, icon: IconName) =>
    items.length ? (
      <section className={`${base.block} ${tone}`} aria-labelledby={`${id}-h`}>
        <div className={`${base.shell} ${styles.faqGrid}`}>
          <div>
            <span className={`${base.factIcon} ${styles.faqMark}`} aria-hidden="true">
              <AutoIcon name={icon} />
            </span>
            <h2 id={`${id}-h`} className={base.h2}>
              {title}
            </h2>
            <p className={base.lead}>{lead}</p>
          </div>
          <div className={base.faq}>
            {items.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    ) : null;
  return (
    <Frame sf={sf} page={page} salesOpen={salesOpen} preview={preview} active="preguntas">
      <PageHead sf={sf} page={page} eyebrow="Preguntas frecuentes" title="Todo claro antes de comprar" lead={sf.facts.eventName} />
      <section className={base.block} aria-labelledby="ayuda-h">
        <div className={base.shell}>
          <Kicker>Atajos</Kicker>
          <h2 id="ayuda-h" className={base.h2}>
            ¿Qué necesitas?
          </h2>
          <ul className={styles.help}>
            {HELP.map((h) => (
              <li key={h.href}>
                <Link href={h.href === '/como-llegar' ? withPreview(h.href, preview) : h.href}>
                  <span className={base.factIcon}>
                    <AutoIcon name={h.icon} />
                  </span>
                  <span>
                    <strong>{h.title}</strong>
                    <small>{h.detail}</small>
                  </span>
                  <span aria-hidden="true" className={styles.helpGo}>
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {group('evento', 'Sobre el evento', 'Lo que más nos preguntan de este evento.', eventFaq, base.toneSoft, 'sparkle')}
      {group(
        'compra',
        'Sobre tu compra',
        'Boletos, código QR, cambios y factura.',
        BUY_FAQ,
        eventFaq.length ? base.toneBase : base.toneSoft,
        'ticket',
      )}
      <section className={`${base.block} ${eventFaq.length ? base.toneSoft : base.toneBase}`} aria-label="Compra segura">
        <div className={`${base.shell} ${styles.safe}`}>
          <p className={base.notice}>
            <span className={base.factIcon}>
              <AutoIcon name="shield" />
            </span>
            <span>{a?.notice || 'Compra solo en este sitio o en taquillas autorizadas. Cada código QR entra una sola vez.'}</span>
          </p>
          <p className={styles.legal}>
            <Link href="/terminos">Términos</Link>
            <span aria-hidden="true">·</span>
            <Link href="/privacidad">Privacidad</Link>
            <span aria-hidden="true">·</span>
            <Link href="/cuenta">Mi cuenta</Link>
          </p>
        </div>
      </section>
      <PageCta sf={sf} salesOpen={salesOpen} next={{ href: withPreview('/evento', preview), label: 'Ver el evento' }} />
    </Frame>
  );
}
