import Link from 'next/link';
import type { CSSProperties } from 'react';
import {
  autoThemeTokens,
  eventDays,
  galleryAssets,
  type ArriveSection,
  type FeatureSection,
  type HighlightsSection,
  type PageImageRef,
  type ScheduleSection,
  type StatsSection,
  type StorefrontPage,
  type TicketsSection,
} from '@boletera/shared';
import { eventSaleMode, inferScene, readSeatMap, type AutoScene } from '@boletera/shared';
import { EventCountdown } from '@/components/EventCountdown';
import { formatPrice } from '@/lib/event-config';
import { scheduleLabel, type PublicStorefront } from '@/lib/tenant-page';
import { AutoIcon } from './AutoIcon';
import { Band, FeatureWide, Gallery, HighlightsList, Lineup, Marquee, MotifLayer, PapelPicado, Rays, Scatter, Wave } from './AutoExtras';
import styles from './AutoHome.module.scss';
import { MapArt, SceneArt, SceneGlyph } from './AutoScenes';
import { SeatMapSection, type SeatMapSectionEvent } from './SeatMapSection';
import { photoSrcSet, SIZES } from './photo';

/**
 * Portada de un evento armada desde el panel (ficha de la IA).
 *
 * El diseño es el de la portada de la Feria de Puebla (10/10 en el capataz)
 * con los colores de la marca del cliente: aquí no se decide nada visual con
 * IA. La ficha solo elige secciones, fotos y textos dentro de los límites del
 * validador; precios, fechas y sede salen de la base.
 */
export function AutoHome({
  sf,
  page,
  salesOpen,
  seatEvent = null,
}: {
  sf: PublicStorefront;
  page: StorefrontPage;
  salesOpen: boolean;
  /** Evento tal cual `GET /discovery/events/:slug`: si vende por mapa, sale «Elige tu zona». */
  seatEvent?: SeatMapSectionEvent | null;
}) {
  const { facts, brand } = sf;
  const tokens = autoThemeTokens(
    { primary: brand.primary, secondary: brand.secondary, accent: brand.accent },
    page.theme.surface,
  );
  const offers = facts.offers.filter((o) => o.available);
  const main = offers[0] ?? null;
  const dateLabel = scheduleLabel(facts.startsAt, facts.endsAt, facts.showtimes);
  const place = facts.venue ? `${facts.venue.name}, ${facts.venue.city}` : '';
  const buyLabel = main ? `${salesOpen ? 'Comprar' : 'Ver boletos'} · ${formatPrice(main.price)}` : 'Ver boletos';
  const future = facts.startsAt && new Date(facts.startsAt).getTime() > Date.now();
  // «Boletos» ya es el botón de la barra: no se repite como liga.
  const nav = page.sections.filter((s) => s.type !== 'tickets' && 'navLabel' in s && s.navLabel) as Array<{
    id: string;
    navLabel: string;
  }>;
  // Mapa del recinto solo cuando el evento vende por zonas (la Feria y los de acceso general no).
  const hasMap = Boolean(
    seatEvent &&
      eventSaleMode({ metadata: seatEvent.metadata, seatMap: seatEvent.seatMap }) === 'map' &&
      readSeatMap(seatEvent.seatMap?.snapshotData),
  );
  if (hasMap) {
    const at = nav.findIndex((n) => page.sections.findIndex((x) => x.id === n.id) > page.sections.findIndex((x) => x.type === 'tickets'));
    nav.splice(at < 0 ? nav.length : at, 0, { id: 'mapa', navLabel: 'Mapa' });
  }
  const img = (ref: PageImageRef | null) => (ref && sf.assets[ref.asset] ? { src: sf.assets[ref.asset], ref } : null);
  const heroImg = img(page.hero.image);
  // Sin logo: el nombre corto (el del cliente si el del evento no cabe en el menú del teléfono).
  const rawWord = brand.wordmark || (facts.eventName.length <= 20 || !brand.name ? facts.eventName : brand.name);
  // Un nombre largo todo en MAYÚSCULAS se lee peor (`mayusculas-largas`): se escribe como el nombre del evento
  // si es el mismo, o con mayúscula inicial por palabra.
  const wordmark =
    rawWord.length > 16 && rawWord === rawWord.toLocaleUpperCase('es-MX')
      ? rawWord.toLocaleLowerCase('es-MX') === facts.eventName.toLocaleLowerCase('es-MX')
        ? facts.eventName
        : rawWord.toLocaleLowerCase('es-MX').replace(/(^|\s)(\p{L})/gu, (_, sp: string, ch: string) => sp + ch.toLocaleUpperCase('es-MX'))
      : rawWord;
  // El pie y lo global usan --font-heading/--font-body: con otro par se cambian en <body> para que la
  // página entera use dos familias (regla `canon-familias`).
  const pairVars = (
    { elegante: 'elegant', moderna: 'modern', urbana: 'urban', editorial: 'editorial', festiva: null } as const
  )[page.theme.fontPair];
  const motif = page.theme.motif ?? 'ninguno';
  // Escena ilustrada: la que eligió la IA o, en páginas de antes, la que se deduce del evento.
  const scene: AutoScene =
    page.theme.scene ?? inferScene([facts.eventName, page.hero.titleLight, page.hero.titleBold, page.hero.intro].join(' '));
  // Secciones sin foto que llevan dibujo: la primera, el público; la segunda, la escena; y así se alternan
  // para que el mismo dibujo no salga dos veces seguidas (el cartel de la portada ya es la escena).
  const artless = page.sections.filter((x) => (x.type === 'feature' || x.type === 'band') && !(x.image && sf.assets[x.image.asset])).map((x) => x.id);
  // Dos franjas del color fuerte seguidas se leen como un solo bloque: la segunda va en el tono claro.
  const softTone: boolean[] = [];
  page.sections.forEach((x, k) => {
    // La portada «cartel» también es una franja del color fuerte.
    const prevDeep =
      k === 0
        ? (page.theme.hero ?? 'dividida') === 'cartel'
        : ['marquee', 'feature', 'band'].includes(page.sections[k - 1].type) && !softTone[k - 1];
    softTone[k] = (x.type === 'feature' || x.type === 'band') && (prevDeep || (x.type === 'feature' && x.flip && k > 0 && page.sections[k - 1].type !== 'feature'));
  });
  const artFor = (id: string) => ({ scene, crowd: artless.indexOf(id) % 2 === 0 });
  const heroStyle = page.theme.hero ?? 'dividida';
  const photos = galleryAssets(page, Object.keys(sf.assets)).map((k) => sf.assets[k]);
  const dayLabel = (iso: string) => {
    const d = new Date(`${iso}T12:00:00Z`);
    return `${WEEKDAY.format(d).replace('.', '')} ${d.getUTCDate()}`;
  };
  // Lo rico lo pone el código, no la IA (Adam, 13-12-2026: «que el código esté tan bien hecho que sea muy
  // fácil de hacer»): con las fotos del cliente la tienda arma sola la portada inmersiva, el mosaico, la foto
  // del boleto y el cierre con fotos encimadas. La ficha de la IA solo trae textos y el orden.
  const shots = pagePhotos(page, sf.assets);
  const heroPhoto = heroImg && heroImg.ref.asset.startsWith('photo:') && heroStyle !== 'cartel' ? heroImg : null;
  const hasGallery = page.sections.some((s) => s.type === 'gallery');
  const autoGalleryAt = !hasGallery && shots.length >= AUTO_GALLERY_MIN ? autoGallerySlot(page) : -1;
  // Fotos que ninguna sección pidió: son las que la tienda acomoda sola. Con pocas fotos (menos de 4) solo
  // se usan esas, para que la misma foto no salga tres veces (respaldo de payasos, 14-12-2026).
  const usedAssets = new Set(
    [page.hero.image, ...page.sections.map((x) => (x as { image?: PageImageRef | null }).image ?? null)]
      .filter((r): r is PageImageRef => Boolean(r))
      .map((r) => r.asset),
  );
  const free = shots.filter((p) => !usedAssets.has(p.asset));
  const plenty = shots.length >= AUTO_GALLERY_MIN;
  const ticketShot = free[0] ?? (plenty ? (shots.find((p) => p.asset !== heroImg?.ref.asset) ?? shots[0] ?? null) : null);
  // Foto del lugar para la tarjeta del mapa: otra libre o, si sobran fotos, la última que no es portada ni boleto.
  const arriveShot =
    free[1] ?? (plenty ? ([...shots].reverse().find((p) => p.asset !== heroImg?.ref.asset && p.asset !== ticketShot?.asset) ?? null) : null);
  const spare = free.slice(2);
  const finalShots = spare.length >= 2 ? spare.slice(-3) : plenty ? shots.slice(-3) : [];
  const secondaryOk =
    page.hero.secondaryLabel &&
    page.hero.secondaryTarget &&
    !/boleto|entrada|comprar/i.test(page.hero.secondaryLabel) &&
    page.sections.find((x) => x.id === page.hero.secondaryTarget)?.type !== 'tickets';
  const heroCopy = (
    <>
      <p className={styles.heroMeta}>
        <span>{dateLabel}</span>
        {place ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{place}</span>
          </>
        ) : null}
      </p>
      {page.hero.kicker ? <p className={styles.heroKicker}>{page.hero.kicker}</p> : null}
      <h1 className={styles.heroTitle} data-long={page.hero.titleBold.length > 18 ? '' : undefined} style={{ '--hero-len': page.hero.titleBold.length } as CSSProperties}>
        {page.hero.titleLight ? <span className={styles.heroLight}>{page.hero.titleLight}</span> : null}
        <span className={styles.heroBold}>{page.hero.titleBold}</span>
      </h1>
      {page.hero.intro ? <p className={styles.heroIntro}>{page.hero.intro}</p> : null}
      {future && facts.startsAt ? (
        <div className={styles.heroCountdown}>
          <EventCountdown target={facts.startsAt} />
        </div>
      ) : null}
      <div className={styles.heroCtas}>
        <Link href="/boletos" className={styles.ctaPrimary}>
          {buyLabel}
        </Link>
        {secondaryOk ? (
          <a href={`#${page.hero.secondaryTarget}`} className={styles.ctaGhost}>
            {page.hero.secondaryLabel} <span aria-hidden="true">→</span>
          </a>
        ) : null}
      </div>
    </>
  );

  return (
    <div
      className={styles.root}
      data-fonts={page.theme.fontPair}
      data-case={titleCase(page)}
      data-surface={page.theme.surface}
      style={tokens as CSSProperties}
    >
      {pairVars ? (
        <style>{`body:not(#ebt-auto){--font-heading:var(--font-${pairVars}-heading);--font-body:var(--font-${pairVars}-body)}`}</style>
      ) : null}
      {sf.preview ? (
        <p className={styles.previewBar} role="status">
          Vista previa: así se verá al publicar. Solo la ve quien tiene esta liga.
        </p>
      ) : null}
      <a className={styles.skipLink} href="#boletos">
        Saltar a boletos
      </a>

      <nav className={styles.nav} aria-label="Principal">
        <Link href="/" className={styles.navBrand}>
          {brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logoUrl} alt={wordmark} className={styles.navLogo} height={44} />
          ) : (
            <>
              <span className={styles.navEmblem} aria-hidden="true">
                <SceneGlyph scene={scene} />
              </span>
              <span className={styles.navWord} title={wordmark}>{wordmark}</span>
            </>
          )}
        </Link>
        <ul className={styles.navLinks}>
          {nav.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.navLabel}</a>
            </li>
          ))}
        </ul>
        <Link href="/boletos" className={styles.navCta}>
          {salesOpen ? 'Comprar boletos' : 'Boletos'}
        </Link>
      </nav>

      {heroPhoto ? (
        // Portada inmersiva (13-12-2026): con una foto real del evento, la foto domina la primera pantalla
        // de orilla a orilla del lado derecho y los textos van al lado sobre el color de la marca. La regla
        // de la riqueza pide que lo primero que se vea sea el evento, no un bloque de texto.
        <header className={styles.heroFoto}>
          <figure className={styles.heroFotoArt}>
            {motif === 'papel-picado' ? <PapelPicado className={styles.heroPapel} count={10} /> : null}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={heroPhoto.src} srcSet={photoSrcSet(heroPhoto.src)} sizes={SIZES.full} alt={heroPhoto.ref.alt} width={1920} height={1280} fetchPriority="high" decoding="async" />
          </figure>
          <div className={`${styles.heroPanel} ${styles.heroFotoCard}`}>
            {motif === 'confeti' || motif === 'estrellas' ? <Scatter motif={motif} seed={11} count={12} edges /> : null}
            {heroCopy}
          </div>
        </header>
      ) : heroStyle === 'cartel' ? (
        <header className={styles.heroCartel}>
          <MotifLayer motif={motif === 'ninguno' ? 'rayos' : motif} seed={3} />
          <figure className={styles.heroCartelArt}>
            {heroImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={heroImg.src} srcSet={photoSrcSet(heroImg.src)} sizes={SIZES.full} alt={heroImg.ref.alt} width={1200} height={800} fetchPriority="high" decoding="async" />
            ) : (
              <AutoPoster sf={sf} scene={scene} />
            )}
          </figure>
          <div className={`${styles.heroPanel} ${styles.heroCartelPanel}`}>
            {heroCopy}
          </div>
        </header>
      ) : (
        <header className={styles.hero}>
          <figure className={`${styles.heroArt} ${!heroImg || heroImg.ref.asset === 'cover' ? styles.heroPoster : ''}`}>
            {motif === 'rayos' ? <Rays className={styles.heroRays} /> : null}
            {motif === 'papel-picado' ? <PapelPicado className={styles.heroPapel} count={12} /> : null}
            {heroImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={heroImg.src} srcSet={photoSrcSet(heroImg.src)} sizes={SIZES.full} alt={heroImg.ref.alt} width={1200} height={800} fetchPriority="high" decoding="async" />
            ) : (
              <AutoPoster sf={sf} scene={scene} />
            )}
          </figure>
          <div className={styles.heroPanel}>
            {motif === 'confeti' || motif === 'estrellas' ? <Scatter motif={motif} seed={11} count={14} edges /> : null}
            {heroCopy}
          </div>
        </header>
      )}

      <main>
        {page.sections.flatMap((s, i) => [
          i === autoGalleryAt ? <AutoGallery key="asi-se-vive" shots={shots} eventName={facts.eventName} /> : null,
          (() => {
          const tone = i % 2 === 0 ? styles.toneSoft : styles.toneBase;
          switch (s.type) {
            case 'stats':
              return <Stats key={s.id} s={s} />;
            case 'highlights':
              return s.variant === 'b' ? (
                <HighlightsList key={s.id} s={s} image={img(s.image)} tone={tone} />
              ) : (
                <Highlights key={s.id} s={s} tone={tone} />
              );
            case 'feature':
              return s.variant === 'b' && img(s.image) && img(s.image)?.ref.asset !== 'cover' ? (
                <FeatureWide
                  key={s.id}
                  s={s}
                  image={img(s.image)}
                  title={<Title title={s.title} accent={s.accent} id={`${s.id}-h`} className={styles.wideTitle} />}
                />
              ) : (
                <Feature key={s.id} s={s} image={img(s.image)} art={artFor(s.id)} soft={softTone[i]} />
              );
            case 'lineup':
              return <Lineup key={s.id} s={s} dayLabel={dayLabel} />;
            case 'gallery':
              return <Gallery key={s.id} s={s} photos={photos} eventName={facts.eventName} />;
            case 'band':
              return <Band key={s.id} s={s} image={img(s.image)} art={artFor(s.id)} soft={softTone[i]} />;
            case 'marquee':
              return <Marquee key={s.id} s={s} />;
            case 'schedule':
              return <Schedule key={s.id} s={s} facts={sf} tone={tone} />;
            case 'tickets':
              return [
                hasMap && seatEvent ? (
                  <SeatMapSection
                    key="mapa"
                    event={seatEvent}
                    accent={brand.accent || brand.primary}
                    sign={wordmark}
                    basePath="/boletos"
                  />
                ) : null,
                <Tickets key={s.id} s={s} sf={sf} salesOpen={salesOpen} shot={ticketShot} />,
              ];
            case 'arrive':
              return <Arrive key={s.id} s={s} sf={sf} image={img(s.image)} tone={tone} shot={arriveShot} />;
            case 'final':
              return (
                <section key={s.id} id={s.id} className={styles.final} aria-labelledby={`${s.id}-h`}>
                  {motif === 'ondas' && waveColor(page.sections[i - 1], i - 1) ? (
                    <Wave color={waveColor(page.sections[i - 1], i - 1)!} />
                  ) : null}
                  <MotifLayer motif={motif} seed={29} />
                  <div className={`${styles.shell} ${styles.finalInner}`}>
                    <h2 id={`${s.id}-h`} className={styles.finalTitle}>
                      {s.title}
                    </h2>
                    <p className={styles.finalMeta}>{[dateLabel, place].filter(Boolean).join(' · ')}</p>
                    <Link href="/boletos" className={styles.ctaPrimary}>
                      {buyLabel}
                    </Link>
                    {finalShots.length >= 2 ? (
                      // Tira de recuerdos debajo del botón: cierre con el evento, sin pedirle nada a la IA.
                      <ul className={styles.finalStack} data-count={finalShots.length} aria-label="Fotos del evento">
                        {finalShots.map((p) => (
                          <li key={p.asset}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={p.src} srcSet={photoSrcSet(p.src)} sizes={SIZES.tile} alt={p.alt} width={1920} height={1280} loading="lazy" decoding="async" />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </section>
              );
            default:
              return null;
          }
          })(),
        ])}
        {autoGalleryAt === page.sections.length ? (
          <AutoGallery key="asi-se-vive" shots={shots} eventName={facts.eventName} />
        ) : null}
      </main>
    </div>
  );
}

function Stats({ s }: { s: StatsSection }) {
  return (
    <section id={s.id} className={styles.stats} aria-label={s.note || 'Cifras'}>
      <ul className={styles.statsList} data-count={s.items.length}>
        {s.items.map((it) => (
          <li key={`${it.value}-${it.label}`}>
            <strong>{it.value}</strong>
            <span>{it.label}</span>
          </li>
        ))}
      </ul>
      {s.note ? <p className={styles.statsNote}>{s.note}</p> : null}
    </section>
  );
}

/** Color de fondo de la sección anterior, para que la onda del cierre salga de ella (null si es oscura). */
function waveColor(prev: StorefrontPage['sections'][number] | undefined, i: number): string | null {
  if (!prev) return null;
  if (['highlights', 'schedule', 'arrive'].includes(prev.type)) return i % 2 === 0 ? 'var(--auto-soft)' : 'var(--auto-bg)';
  if (['tickets', 'stats', 'gallery'].includes(prev.type)) return 'var(--auto-bg)';
  return null;
}

function Highlights({ s, tone }: { s: HighlightsSection; tone: string }) {
  return (
    <section id={s.id} className={`${styles.block} ${tone}`} aria-labelledby={`${s.id}-h`}>
      <div className={styles.shell}>
        <h2 id={`${s.id}-h`} className={styles.h2}>
          {s.title}
        </h2>
        {s.lead ? <p className={styles.lead}>{s.lead}</p> : null}
        <ul className={styles.bento} data-count={s.items.length}>
          {s.items.map((it, i) => (
            <li key={it.name} className={`${styles.tile} ${i === 0 ? styles.tileLead : ''}`}>
              <span className={styles.tileIcon}>
                <AutoIcon name={it.icon} />
              </span>
              <h3>{it.name}</h3>
              {it.blurb ? <p>{it.blurb}</p> : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * Títulos de sección en mayúsculas (par «festiva») solo si TODOS son cortos: el
 * capataz marca `mayusculas-largas` arriba de 24 letras, y «TODO» en mayúsculas se
 * lee como nota de programador. Si uno no cabe, toda la página va en frase con la
 * letra del cuerpo (mezclar los dos estilos se ve desordenado).
 */
function titleCase(page: StorefrontPage): 'frase' | undefined {
  const titles = page.sections.map((s) => ('title' in s ? s.title : '')).filter(Boolean);
  return titles.some((t) => t.length > 24 || /(^|\s)todo(\s|$)/i.test(t)) ? 'frase' : undefined;
}

function Title({ title, accent, id, className }: { title: string; accent: string; id: string; className: string }) {
  if (!accent || !title.includes(accent)) {
    return (
      <h2 id={id} className={className}>
        {title}
      </h2>
    );
  }
  const at = title.indexOf(accent);
  return (
    <h2 id={id} className={className}>
      {title.slice(0, at)}
      <em>{accent}</em>
      {title.slice(at + accent.length)}
    </h2>
  );
}

function Feature({
  s,
  image,
  art,
  soft,
}: {
  s: FeatureSection;
  image: { src: string; ref: PageImageRef } | null;
  art: { scene: AutoScene; crowd: boolean };
  soft: boolean;
}) {
  return (
    <section id={s.id} className={`${styles.feature} ${soft ? styles.featureAlt : ''}`} aria-labelledby={`${s.id}-h`}>
      <div className={`${styles.shell} ${styles.stage} ${s.flip ? styles.stageFlip : ''}`}>
        {image ? (
          <figure className={styles.stagePhoto}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.src} srcSet={photoSrcSet(image.src)} sizes={SIZES.full} alt={image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
          </figure>
        ) : (
          // Sin foto del cliente: el dibujo de la escena, nunca una franja de puro texto.
          <figure className={`${styles.stagePhoto} ${styles.sceneFrame}`}>
            <SceneArt scene={art.scene} crowd={art.crowd} />
          </figure>
        )}
        <div className={styles.stageCopy}>
          <Title title={s.title} accent={s.accent} id={`${s.id}-h`} className={`${styles.h2} ${styles.stageTitle}`} />
          <ul className={styles.facts}>
            {s.facts.map((f) => (
              <li key={f.text}>
                <span className={styles.factIcon}>
                  <AutoIcon name={f.icon} />
                </span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const POSTER_MONTH = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' });

/**
 * Cartel tipográfico cuando el cliente aún no sube su portada: sol de rayos con los
 * colores de la marca (SVG sin texto), las fechas reales al centro y el nombre del
 * evento abajo, en HTML con fondo sólido para que el contraste se mida y se lea bien.
 * Nunca un bloque vacío (reglas `escaparate-incompleto` e `ilustracion-vacia`).
 */
function AutoPoster({ sf, scene }: { sf: PublicStorefront; scene: AutoScene }) {
  const { facts } = sf;
  const days = eventDays(facts.startsAt, facts.endsAt);
  const first = days[0] ? new Date(`${days[0]}T12:00:00Z`) : null;
  const last = days.length > 1 ? new Date(`${days[days.length - 1]}T12:00:00Z`) : null;
  const dayText = first ? (last ? `${first.getUTCDate()}–${last.getUTCDate()}` : String(first.getUTCDate())) : 'Pronto';
  const months = first
    ? [first, last]
        .filter((d): d is Date => Boolean(d))
        .map((d) => POSTER_MONTH.format(d).replace('.', ''))
        .filter((m, i, all) => all.indexOf(m) === i)
    : [];
  const monthText = first ? `${months.join(' – ')} ${first.getUTCFullYear()}` : '';
  return (
    <div className={styles.autoPoster} role="img" aria-label={`Cartel de ${facts.eventName}: ${dayText} ${monthText}`}>
      <SceneArt scene={scene} className={styles.posterRays} />
      <div className={styles.posterDate} aria-hidden="true">
        <strong>{dayText}</strong>
        {monthText ? <span>{monthText}</span> : null}
      </div>
      <div className={styles.posterName} aria-hidden="true">
        <strong>{facts.eventName}</strong>
        {facts.venue ? <span>{facts.venue.city}</span> : null}
      </div>
    </div>
  );
}

const WEEKDAY = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short' });
const MONTH = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'long' });

function Schedule({ s, facts: sf, tone }: { s: ScheduleSection; facts: PublicStorefront; tone: string }) {
  const days = eventDays(sf.facts.startsAt, sf.facts.endsAt);
  const labels = new Map(s.entries.map((e) => [e.date, e.label]));
  if (!days.length) return null;
  // En teléfono, con muchos días, solo se ven los que tienen rótulo (la página no pasa de 8 pantallas).
  const foldPlain = days.length > 7 && s.entries.some((e) => days.includes(e.date));
  return (
    <section id={s.id} className={`${styles.block} ${tone}`} aria-labelledby={`${s.id}-h`}>
      <div className={styles.shell}>
        <h2 id={`${s.id}-h`} className={styles.h2}>
          {s.title}
        </h2>
        {s.note ? (
          <p className={styles.stripNote}>
            <span className={styles.factIcon}>
              <AutoIcon name="calendar" />
            </span>
            {s.note}
          </p>
        ) : null}
        <ol className={styles.stripDays} aria-label={s.title}>
          {days.map((iso) => {
            const d = new Date(`${iso}T12:00:00Z`);
            const label = labels.get(iso);
            return (
              <li key={iso} className={foldPlain && !label ? styles.dayPlain : undefined}>
                <Link href="/boletos" className={`${styles.day} ${label ? styles.dayWithLabel : ''}`}>
                  <span className={styles.dayName}>{WEEKDAY.format(d).replace('.', '')}</span>
                  <span className={styles.dayNum}>{d.getUTCDate()}</span>
                  <span className={styles.srOnly}>de {MONTH.format(d)}</span>
                  {label ? <span className={styles.dayLabel}>{label}</span> : null}
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Tickets({
  s,
  sf,
  salesOpen,
  shot,
}: {
  s: TicketsSection;
  sf: PublicStorefront;
  salesOpen: boolean;
  shot: Shot | null;
}) {
  const offers = sf.facts.offers.filter((o) => o.available);
  const [main, ...others] = offers;
  return (
    <section id={s.id} className={styles.tickets} aria-labelledby={`${s.id}-h`}>
      <div className={styles.shell}>
        <h2 id={`${s.id}-h`} className={styles.h2}>
          {s.title}
        </h2>
        <div className={`${styles.ticketRow} ${others.length || s.upcoming.length ? '' : styles.ticketRowSolo}`}>
          <article className={`${styles.stub} ${shot ? styles.stubWithPhoto : ''}`}>
            {shot ? (
              // El boleto lleva la foto del evento como un boleto impreso de verdad.
              <figure className={styles.stubPhoto}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shot.src} srcSet={photoSrcSet(shot.src)} sizes={SIZES.full} alt={shot.alt} width={1920} height={1280} loading="lazy" decoding="async" />
                <figcaption>{sf.facts.eventName}</figcaption>
              </figure>
            ) : null}
            <div className={styles.stubMain}>
              <p className={styles.stubKicker}>{main ? main.name : 'Boletos'}</p>
              {main ? (
                <p className={styles.stubPrice}>
                  {formatPrice(main.price)}
                  <span>MXN</span>
                </p>
              ) : (
                <p className={styles.stubSoon}>Muy pronto a la venta</p>
              )}
              {main?.description ? <p className={styles.stubBlurb}>{main.description}</p> : null}
              {s.perks.length ? (
                <ul className={styles.stubPerks}>
                  {s.perks.map((perk) => (
                    <li key={perk}>
                      <Check />
                      {perk}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className={styles.stubSide}>
              <span className={styles.stubQr} aria-hidden="true">
                <AutoIcon name="qr" />
              </span>
              <Link href="/boletos" className={styles.ctaPrimary}>
                {salesOpen && main ? 'Comprar' : 'Ver boletos'}
              </Link>
            </div>
          </article>

          {others.length || s.upcoming.length ? (
            <ul className={styles.upcoming}>
              {others.map((o) => (
                <li key={o.zone}>
                  <span className={styles.factIcon}>
                    <AutoIcon name="ticket" />
                  </span>
                  <div>
                    <h3>{o.name}</h3>
                    {o.description ? <p>{o.description}</p> : null}
                  </div>
                  <span className={styles.upcomingPrice}>{formatPrice(o.price)}</span>
                </li>
              ))}
              {s.upcoming.map((u) => (
                <li key={u.name}>
                  <span className={styles.factIcon}>
                    <AutoIcon name="calendar" />
                  </span>
                  <div>
                    <h3>{u.name}</h3>
                    {u.blurb ? <p>{u.blurb}</p> : null}
                  </div>
                  {u.tag ? <span className={styles.upcomingTag}>{u.tag}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Arrive({
  s,
  sf,
  image,
  tone,
  shot,
}: {
  s: ArriveSection;
  sf: PublicStorefront;
  image: { src: string; ref: PageImageRef } | null;
  tone: string;
  shot: Shot | null;
}) {
  const v = sf.facts.venue;
  const mapQuery = v && v.name && !/por anunciar/i.test(v.name) ? [v.name, v.address, v.city, v.state].filter(Boolean).join(', ') : '';
  const mapHref = v?.mapsUrl || (mapQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}` : '');
  const cardPhoto = image ? { src: image.src, alt: image.ref.alt } : shot ? { src: shot.src, alt: shot.alt } : null;
  return (
    <section id={s.id} className={`${styles.block} ${tone}`} aria-labelledby={`${s.id}-h`}>
      <div className={`${styles.shell} ${s.faq.length || s.notice ? styles.arriveGrid : ''}`}>
        <div>
          <h2 id={`${s.id}-h`} className={styles.h2}>
            {s.title}
          </h2>
          <ul className={styles.arriveList}>
            <li>
              <span className={styles.factIcon}>
                <AutoIcon name="pin" />
              </span>
              <span>
                <strong>{v?.name ?? 'Sede por anunciar'}</strong>
                {v ? [v.address, v.city].filter(Boolean).join(', ') : null}
              </span>
            </li>
            {s.hours ? (
              <li>
                <span className={styles.factIcon}>
                  <AutoIcon name="clock" />
                </span>
                <span>
                  <strong>{s.hours}</strong>
                </span>
              </li>
            ) : null}
            {s.transport ? (
              <li>
                <span className={styles.factIcon}>
                  <AutoIcon name="bus" />
                </span>
                <span>
                  <strong>{s.transport}</strong>
                </span>
              </li>
            ) : null}
          </ul>
          {mapHref && (cardPhoto || !image) ? (
            // Tarjeta del lugar: foto del evento con el alfiler y el enlace al mapa. Sin iframe: no pesa,
            // no atrapa el dedo en el teléfono y siempre se ve completa.
            <a className={`${styles.arriveMap} ${cardPhoto ? '' : styles.arriveMapDrawn}`} data-mapa="" href={mapHref} target="_blank" rel="noreferrer noopener">
              {cardPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cardPhoto.src} srcSet={photoSrcSet(cardPhoto.src)} sizes={SIZES.full} alt={cardPhoto.alt} width={1920} height={1280} loading="lazy" decoding="async" />
              ) : (
                // Sin foto del lugar: el plano dibujado con el alfiler, nunca solo un botón.
                <MapArt />
              )}
              <span className={styles.arriveMapChip}>
                <AutoIcon name="pin" />
                <span>
                  <strong title={v?.name ?? undefined}>{v?.name ?? 'La sede'}</strong>
                  Abrir en el mapa <span aria-hidden="true">→</span>
                </span>
              </span>
            </a>
          ) : (
            <>
              {image ? (
                <figure className={styles.arrivePhoto}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.src} srcSet={photoSrcSet(image.src)} sizes={SIZES.full} alt={image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
                </figure>
              ) : null}
              {mapHref ? (
                <a className={styles.ctaGhost} href={mapHref} target="_blank" rel="noreferrer noopener">
                  Abrir en el mapa <span aria-hidden="true">→</span>
                </a>
              ) : null}
            </>
          )}
        </div>
        {s.faq.length || s.notice ? (
          <aside className={styles.faq} aria-label="Preguntas frecuentes">
            {s.faq.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
            {s.notice ? (
              <p className={styles.notice}>
                <span className={styles.factIcon}>
                  <AutoIcon name="shield" />
                </span>
                <span>{s.notice}</span>
              </p>
            ) : null}
          </aside>
        ) : null}
      </div>
    </section>
  );
}

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

// ---------------------------------------------------------------- lo que arma el código con las fotos

type Shot = { asset: string; src: string; alt: string; caption: string };

/** Mosaico «Así se vive»: con 4 fotos o más la tienda lo pone sola si la ficha no trae galería. */
const AUTO_GALLERY_MIN = 4;

/**
 * Las fotos reales del cliente (no el cartel) en el orden de la página, cada una con un pie corto
 * sacado del título de la sección donde sale (la portada usa el nombre del evento). Sin IA.
 */
function pagePhotos(page: StorefrontPage, assets: Record<string, string>): Shot[] {
  const out = new Map<string, Shot>();
  const add = (ref: PageImageRef | null | undefined, caption: string) => {
    if (!ref || !ref.asset.startsWith('photo:') || !assets[ref.asset] || out.has(ref.asset)) return;
    out.set(ref.asset, { asset: ref.asset, src: assets[ref.asset], alt: ref.alt, caption: shortCaption(caption) });
  };
  add(page.hero.image, page.hero.kicker);
  for (const s of page.sections) {
    const ref = (s as { image?: PageImageRef | null }).image;
    add(ref, 'title' in s ? s.title : '');
  }
  for (const key of Object.keys(assets).filter((k) => k.startsWith('photo:')).sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)))) {
    add({ asset: key, alt: '' }, '');
  }
  return [...out.values()];
}

function shortCaption(text: string): string {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const words = t.split(' ');
  // Un pie cortado a la mitad («de fiesta en el…») se ve descuidado: si no cabe entero, no lleva pie.
  return words.length <= 4 && t.length <= 24 ? t : '';
}

/** Dónde va el mosaico automático: antes de los boletos; si no hay, antes de cómo llegar o del cierre. */
function autoGallerySlot(page: StorefrontPage): number {
  for (const type of ['tickets', 'arrive', 'final'] as const) {
    const i = page.sections.findIndex((s) => s.type === type);
    if (i !== -1) return i;
  }
  return page.sections.length;
}

function AutoGallery({ shots, eventName }: { shots: Shot[]; eventName: string }) {
  const list = shots.slice(0, 5);
  return (
    <section id="asi-se-vive" className={styles.autoGallery} aria-labelledby="asi-se-vive-h">
      <div className={styles.shell}>
        <h2 id="asi-se-vive-h" className={styles.h2}>
          Así se vive
        </h2>
        <ul className={styles.autoMosaic} data-count={list.length}>
          {list.map((p, i) => (
            <li key={p.asset}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.src}
                srcSet={photoSrcSet(p.src)}
                sizes={i === 0 ? SIZES.full : SIZES.tile}
                alt={p.alt || `${eventName}, foto ${i + 1}`}
                width={1920}
                height={1280}
                loading="lazy"
                decoding="async"
              />
              {p.caption ? <span className={styles.autoCaption} title={p.caption}>{p.caption}</span> : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
