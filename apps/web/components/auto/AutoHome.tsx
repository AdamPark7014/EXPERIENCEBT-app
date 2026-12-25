import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import {
  atraccionDe,
  atraccionesSinRepetir,
  eventDays,
  galleryAssets,
  hablaDelBoleto,
  perksForOffer,
  type ArriveSection,
  type FeatureSection,
  type HighlightsSection,
  type PageImageRef,
  type ScheduleSection,
  type StatsSection,
  type StorefrontPage,
  repartirHistoria,
  repartirPreguntas,
  repartirReglas,
  sobranEnTelefono,
  type TicketsSection,
  yaDicho,
} from '@boletera/shared';
import { eventSaleMode, readSeatMap, saleZonesFromMap, type AutoScene } from '@boletera/shared';
import { EventCountdown } from '@/components/EventCountdown';
import { formatPrice } from '@/lib/event-config';
import { scheduleLabel, type PublicStorefront } from '@/lib/tenant-page';
import { AutoIcon, AutoIcon3D } from './AutoIcon';
import { AMBIENTE, Band, FeatureWide, Gallery, HighlightsList, Lineup, Marquee, MotifLayer, PapelPicado, Rays, Scatter, Wave } from './AutoExtras';
import styles from './AutoHome.module.scss';
import { Comparador, Historia, Horario, Pasos, Preguntas, preguntasDeDatos } from './AutoContenido';
import { AutoRoot, autoScene, autoWordmark } from './AutoRoot';
import { MapArt, SceneArt } from './AutoScenes';
import { SeatMapSection, type SeatMapSectionEvent } from './SeatMapSection';
import { bancoAncho, apoyoDe, bancoDe, esCartel, esDelBanco, foto, fotoChica, SIZES, type Shot as FotoSuelta } from './photo';
import { aTodoLoAncho, detallesDeZona, esFoto, fechaLarga, fotoTarjetas, medidaTitulo, renglones, textoDelEvento, type GrupoTarjetas } from './arte';
import arte from './Arte.module.scss';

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
  page: guardada,
  salesOpen,
  seatEvent = null,
  preview = null,
}: {
  sf: PublicStorefront;
  page: StorefrontPage;
  salesOpen: boolean;
  /** Evento tal cual `GET /discovery/events/:slug`: si vende por mapa, sale «Elige tu zona». */
  seatEvent?: SeatMapSectionEvent | null;
  /** Liga de vista previa del borrador: el menú la conserva al cambiar de ruta. */
  preview?: string | null;
}) {
  const { facts, brand } = sf;
  const offers = facts.offers.filter((o) => o.available);
  const dateLabel = scheduleLabel(facts.startsAt, facts.endsAt, facts.showtimes);
  const place = facts.venue ? `${facts.venue.name}, ${facts.venue.city}` : '';
  const future = facts.startsAt && new Date(facts.startsAt).getTime() > Date.now();
  // Mapa del recinto solo cuando el evento vende por zonas (la Feria y los de acceso general no).
  const hasMap = Boolean(
    seatEvent &&
      eventSaleMode({ metadata: seatEvent.metadata, seatMap: seatEvent.seatMap }) === 'map' &&
      readSeatMap(seatEvent.seatMap?.snapshotData),
  );
  // Con mapa, «desde» es la zona más barata que se puede tocar en el recinto.
  const mapa = hasMap ? readSeatMap(seatEvent!.seatMap?.snapshotData) : null;
  const zonas = mapa ? saleZonesFromMap(mapa, seatEvent!.offers ?? []).filter((z) => !z.soldOut) : [];
  const precios = zonas.length ? zonas.map((z) => z.price) : offers.map((o) => o.price);
  const desde = precios.length ? Math.min(...precios) : null;
  const buyLabel =
    desde == null ? 'Ver boletos' : precios.length > 1 ? `Boletos desde ${formatPrice(desde)}` : `${salesOpen ? 'Comprar' : 'Ver boletos'} · ${formatPrice(desde)}`;
  // Las preguntas se reparten con la ruta «Preguntas»: ninguna sale en las dos.
  const ficha: StorefrontPage = {
    ...guardada,
    sections: guardada.sections.map((x) => (x.type === 'arrive' ? { ...x, faq: repartirPreguntas(x.faq, guardada.info?.faq ?? []).portada } : x)),
  };
  // Lo que los boletos y «Cómo llegar» ya dicen completo no se repite en las atracciones. Con mapa la sección de boletos no
  // sale: solo cuentan los beneficios con etiqueta, que van junto al recinto.
  const dichos = [
    ...(hasMap ? [] : offers.map((o) => `${o.name}: ${o.description ?? ''}`)),
    ...ficha.sections.flatMap((x) =>
      x.type === 'tickets'
        ? x.perks.filter((p) => !hasMap || p.includes(':'))
        : x.type === 'arrive'
          ? [...x.faq.map((f) => `${f.q} ${f.a}`), x.notice, x.hours, x.transport]
          : [],
    ),
  ];
  const page: StorefrontPage = {
    ...ficha,
    sections: ficha.sections.map((x) =>
      x.type === 'highlights' ? { ...x, items: atraccionesSinRepetir(x.items, dichos, x.image ? atraccionDe(x.items, x.image.alt) : -1) } : x,
    ),
  };
  const img = (ref: PageImageRef | null) => (ref && sf.assets[ref.asset] ? { src: sf.assets[ref.asset], ref } : null);
  const heroImg = img(page.hero.image);
  const wordmark = autoWordmark(sf);
  const motif = page.theme.motif ?? 'ninguno';
  const scene: AutoScene = autoScene(sf, page);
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
  // El arte a sangre (maqueta del 21-12-2026): una foto llena la primera pantalla; un cartel se ve completo sobre su
  // propio arte difuminado, con el texto a un lado. Una foto chica o con la cara muy cerca va enmarcada como el cartel.
  // Sin imagen queda el cartel dibujado de siempre.
  const heroCartel = heroImg && (heroImg.ref.asset === 'cover' ? !esFoto(heroImg.src) : esCartel(heroImg.src)) || (heroImg && !aTodoLoAncho(heroImg.src)) ? heroImg : null;
  // Lo que el cliente no cubre lo ponen las fotos del banco que quedan con el evento, una vez cada una. Sin foto del cliente
  // abre una de ellas, marcada como ilustrativa.
  const sinFotos = !heroImg && shots.length === 0;
  const banco = bancoDe(scene, textoDelEvento(sf, page), sinFotos);
  const tomar = (ancha = false): FotoSuelta | null => {
    const k = ancha ? banco.findIndex((b) => bancoAncho(b.src)) : 0;
    return k === -1 ? null : (banco.splice(k, 1)[0] ?? null);
  };
  const apoyo = apoyoDe(banco);
  const tomarApoyo = (): FotoSuelta | null => tomar() ?? apoyo.shift() ?? null;
  const heroBanco = heroImg ? null : tomar(true);
  const heroPhoto = heroBanco ? { src: heroBanco.src, ref: { asset: 'banco', alt: heroBanco.alt } } : heroImg && !heroCartel ? heroImg : null;
  // Sin una sola foto del cliente la página arma su galería «Ambiente» con cuatro del banco, siempre como ilustrativas.
  const ambiente = sinFotos && banco.length >= 5 ? (banco.length >= 8 ? [2, 3, 4, 5] : [1, 2, 3, 4]).map((k) => banco[k]) : null;
  if (ambiente) for (const f of ambiente) banco.splice(banco.indexOf(f), 1);
  // «Conoce más» lleva tres del banco solo si con las demás alcanza para las secciones.
  const fotosExplora = banco.length >= (sinFotos ? 6 : 4) ? [banco[0], banco[1], banco[3]] : null;
  if (fotosExplora) for (const f of fotosExplora) banco.splice(banco.indexOf(f), 1);
  const agrupadas = fotoTarjetas(page, img);
  const tarjetas = agrupadas && { ...agrupadas, resto: agrupadas.resto.filter((it) => !hablaDelBoleto(it.name, offers)) };
  const hasGallery = page.sections.some((s) => s.type === 'gallery');
  const autoGalleryAt = !hasGallery && !tarjetas && shots.length >= AUTO_GALLERY_MIN ? autoGallerySlot(page) : -1;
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
  const finalShots = spare.length >= 2 ? spare.slice(-3) : plenty && !tarjetas ? shots.slice(-3) : [];
  const pide = (test: (x: StorefrontPage['sections'][number]) => boolean) => page.sections.some(test);
  // La página cierra como abrió: con el evento a sangre y una foto que aún no sale. Después van las secciones, de la que más la
  // necesita a la que menos; a la que no le toca, lleva su dibujo o va sin foto, nunca una repetida.
  const cierreFrom = finalShots.length < 2 ? ([hasMap ? free[0] : null, spare[0]].find((p) => p && aTodoLoAncho(p.src)) ?? null) : null;
  const franja = pide((x) => x.type === 'band' && !img(x.image)) && banco.length > 1 ? tomar() : null;
  const cierre = finalShots.length < 2 ? (cierreFrom ?? tomar(true)) : null;
  const fotoAtracciones = pide((x) => x.type === 'highlights' && !img(x.image)) ? tomar() : null;
  const destacado = sinFotos ? page.sections.find((x) => x.type === 'feature' && !img(x.image)) : null;
  const fotoDestacado = destacado ? tomar() : null;
  // «De qué se trata» se lleva la foto del cliente que nadie pidió; los boletos comparados pueden ir con una del banco o sin foto.
  const historia = repartirHistoria(page, Boolean(heroPhoto || heroCartel)).portada;
  const comparar = !hasMap && offers.length > 1;
  const suya = historia.length && comparar ? ticketShot : null;
  const fotoHistoria = historia.length ? (suya ?? tomar()) : null;
  const fotoBoleto = (suya ? null : ticketShot) ?? (hasMap ? null : tomarApoyo());
  const fotoFunciones = tomarApoyo();
  // La del banco acompaña a las preguntas con su aviso, nunca como si fuera la sede.
  const fotoAmbiente = tomarApoyo();
  const fotoPasos = comparar ? null : tomarApoyo();
  // Lo que la portada cuenta además de la ficha: sale solo si hay con qué (Adam, 25-12-2026: «muy poco contenido»).
  const presenta = facts.orgName && facts.orgName.trim().toLocaleLowerCase('es-MX') !== facts.eventName.trim().toLocaleLowerCase('es-MX') ? facts.orgName : '';
  const llegada = page.sections.find((x) => x.type === 'arrive');
  const suyas = llegada?.type === 'arrive' ? llegada.faq : [];
  const preguntas = [...suyas, ...preguntasDeDatos(sf, [...suyas, ...(page.info?.faq ?? [])]).slice(0, Math.max(0, 6 - suyas.length))];
  const enTelefonoNo = sobranEnTelefono(page.sections, shots.length);
  const primera = page.sections.findIndex((x) => x.type !== 'stats' && x.type !== 'marquee');
  const liga = (ruta: string) => (preview ? `${ruta}?preview=${encodeURIComponent(preview)}` : ruta);
  // Los fondos claros se alternan en el orden en que salen, haya o no cada sección.
  let suave = false;
  const otroTono = () => ((suave = !suave) ? styles.toneSoft : styles.toneBase);
  const secondaryOk =
    page.hero.secondaryLabel &&
    page.hero.secondaryTarget &&
    !/boleto|entrada|comprar/i.test(page.hero.secondaryLabel) &&
    page.sections.find((x) => x.id === page.hero.secondaryTarget)?.type !== 'tickets';
  const titulo = renglones(page.hero.titleLight, page.hero.titleBold);
  const arteCopy = (
    <div className={arte.arteCopy}>
      {heroBanco ? <span className={arte.enPortada}>Imagen ilustrativa</span> : null}
      <h1 className={arte.arteTitulo} style={medidaTitulo(titulo) as CSSProperties}>
        {titulo.map((t) => (
          <span key={t}>{t} </span>
        ))}
      </h1>
      <div className={arte.artePie}>
        <p className={arte.arteDatos}>
          <strong>{fechaLarga(facts)}</strong>
          {place ? <span>{place}</span> : null}
        </p>
        <div className={arte.arteCtas} data-telefono={hasMap ? undefined : ''}>
          <Link href="/boletos" className={styles.ctaPrimary} data-cta-cabecera={hasMap ? undefined : ''}>
            {buyLabel}
          </Link>
          {hasMap ? (
            <a href="#mapa" className={arte.arteOtro}>
              Ver el recinto en 3D
            </a>
          ) : secondaryOk ? (
            <a href={`#${page.hero.secondaryTarget}`} className={arte.arteOtro}>
              {page.hero.secondaryLabel}
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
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
        <Link href="/boletos" className={styles.ctaPrimary} data-cta-cabecera={hasMap ? undefined : ''}>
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
    <AutoRoot sf={sf} page={page} salesOpen={salesOpen} active="inicio" preview={preview} extraNav={hasMap ? [{ href: '#mapa', label: 'Lugares' }] : []} sobreArte={Boolean(heroPhoto || heroCartel)} ctaEnPortada={!hasMap} abreMapa={hasMap} desde={desde}>
      {heroPhoto ? (
        <section aria-label="Portada" className={arte.arte} data-arte="">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={arte.arteOrillas} src={fotoChica(heroPhoto.src)} alt="" aria-hidden="true" width={64} height={64} loading="lazy" decoding="async" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={arte.arteFoto} {...foto(heroPhoto.src)} sizes={SIZES.cover} alt={heroPhoto.ref.alt} width={1920} height={1280} fetchPriority="high" decoding="async" />
          {arteCopy}
        </section>
      ) : heroCartel ? (
        <section aria-label="Portada" className={arte.arte} data-arte="" data-cartel={heroStyle}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={arte.arteFondo} src={foto(heroCartel.src).src} alt="" aria-hidden="true" width={64} height={64} decoding="async" />
          <div className={arte.arteDos}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={arte.arteCartel} src={foto(heroCartel.src).src} srcSet={foto(heroCartel.src).srcSet} sizes={SIZES.tile} alt={heroCartel.ref.alt} fetchPriority="high" decoding="async" />
            {arteCopy}
          </div>
        </section>
      ) : heroStyle === 'cartel' ? (
        <section aria-label="Portada" className={styles.heroCartel}>
          <MotifLayer motif={motif === 'ninguno' ? 'rayos' : motif} seed={3} />
          <figure className={styles.heroCartelArt}>
            <AutoPoster sf={sf} scene={scene} />
          </figure>
          <div className={`${styles.heroPanel} ${styles.heroCartelPanel}`}>
            {heroCopy}
          </div>
        </section>
      ) : (
        <section aria-label="Portada" className={styles.hero}>
          <figure className={`${styles.heroArt} ${styles.heroPoster}`}>
            {motif === 'rayos' ? <Rays className={styles.heroRays} /> : null}
            {motif === 'papel-picado' ? <PapelPicado className={styles.heroPapel} count={12} /> : null}
            <AutoPoster sf={sf} scene={scene} />
          </figure>
          <div className={styles.heroPanel}>
            {motif === 'confeti' || motif === 'estrellas' ? <Scatter motif={motif} seed={11} count={14} edges /> : null}
            {heroCopy}
          </div>
        </section>
      )}

      <main>
        {hasMap && seatEvent ? (
          <SeatMapSection
            event={seatEvent}
            accent={brand.accent || brand.primary}
            sign={wordmark}
            poster={foto((heroImg ?? heroPhoto)?.src ?? '').src}
            basePath="/boletos"
            detalles={detallesDeZona(page)}
          />
        ) : null}
        {page.sections.flatMap((s, i) => [
          i === primera ? (
            <Historia
              key="historia"
              parrafos={historia}
              presenta={presenta}
              shot={fotoHistoria}
              dibujo={<SceneArt scene={scene} crowd />}
              tone={historia.length ? otroTono() : ''}
              href={liga('/evento')}
            />
          ) : null,
          tarjetas && i === tarjetas.en ? <Tarjetas key="tarjetas" t={tarjetas} tone={otroTono()} /> : null,
          i === autoGalleryAt ? <AutoGallery key="asi-se-vive" shots={shots} eventName={facts.eventName} /> : null,
          guardar(enTelefonoNo.has(s.id), s.id, (() => {
          if (tarjetas?.ids.has(s.id)) return null;
          // Un destacado en tono claro cuenta como fondo suave; uno del color fuerte ya separa.
          if (s.type === 'feature' || s.type === 'band') suave = softTone[i] || (s.type === 'feature' && s.variant === 'b');
          switch (s.type) {
            case 'stats':
              return <Stats key={s.id} s={s} />;
            case 'highlights':
              return s.variant === 'b' || fotoAtracciones || img(s.image) ? (
                <HighlightsList
                  key={s.id}
                  s={s}
                  image={img(s.image) ?? (fotoAtracciones ? { src: fotoAtracciones.src, ref: { asset: 'banco', alt: fotoAtracciones.alt } } : null)}
                  tone={otroTono()}
                />
              ) : (
                <Highlights key={s.id} s={s} tone={otroTono()} />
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
                <Feature key={s.id} s={s} image={img(s.image) ?? (fotoDestacado && s.id === destacado?.id ? { src: fotoDestacado.src, ref: { asset: 'banco', alt: fotoDestacado.alt } } : null)} art={artFor(s.id)} soft={softTone[i]} />
              );
            case 'lineup':
              return <Lineup key={s.id} s={s} dayLabel={dayLabel} />;
            case 'gallery':
              return <Gallery key={s.id} s={s} photos={photos} eventName={facts.eventName} />;
            case 'band':
              // Sin foto del cliente, la franja de emoción lleva un ambiente del banco propio (no otra ilustración).
              return <Band key={s.id} s={s} image={img(s.image) ?? (franja ? { src: franja.src, ref: { asset: 'banco', alt: franja.alt } } : null)} art={artFor(s.id)} soft={softTone[i]} className={sinFotos || historia.length ? arte.sobraTelefono : ''} />;
            case 'marquee':
              return <Marquee key={s.id} s={s} />;
            case 'schedule':
              return <Schedule key={s.id} s={s} facts={sf} tone={otroTono()} shot={fotoFunciones} />;
            case 'tickets':
              // Con mapa, las zonas y sus precios ya están junto al recinto: repetirlos solo alarga la página.
              return [
                ambiente ? <Gallery key="ambiente" className={arte.sobraTelefono} s={AMBIENTE} photos={ambiente} eventName={facts.eventName} /> : null,
                pide((x) => x.type === 'schedule') ? null : <Horario key="horario" sf={sf} program={page.info?.program ?? []} shot={fotoFunciones} tone={otroTono()} />,
                comparar ? (
                  <Comparador key={s.id} s={s} sf={sf} salesOpen={salesOpen} shot={fotoBoleto} tone={otroTono()} />
                ) : hasMap ? null : (
                  <Tickets key={s.id} s={s} sf={sf} salesOpen={salesOpen} shot={fotoBoleto} />
                ),
                // Con boletos comparados, los pasos van en la misma sección.
                comparar ? null : <Pasos key="compra" sf={sf} conMapa={hasMap} shot={fotoPasos} tone={otroTono()} />,
              ];
            case 'arrive':
              return [
                <Arrive key={s.id} s={s} sf={sf} image={img(s.image)} tone={otroTono()} shot={arriveShot} reglas={repartirReglas(page.info?.rules ?? [], s.notice).portada} />,
                <Preguntas key="dudas" items={preguntas} shot={fotoAmbiente} dibujo={<SceneArt scene={scene} crowd />} tone={otroTono()} href={liga('/preguntas')} />,
              ];
            case 'final':
              return [
                <Explore key="explora" preview={preview} tone={otroTono()} fotos={fotosExplora} corta={sinFotos} />,
                (
                <section key={s.id} id={s.id} className={`${styles.final} ${cierre ? arte.cierre : ''} ${cierre && esDelBanco(cierre.src) ? arte.cierreBanco : ''}`} aria-labelledby={`${s.id}-h`}>
                  {cierre ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={arte.cierreFoto} {...foto(cierre.src)} sizes={SIZES.cover} alt={cierre.alt} width={1920} height={1280} loading="lazy" decoding="async" />
                  ) : null}
                  {!cierre && motif === 'ondas' && waveColor(page.sections[i - 1], i - 1) ? (
                    <Wave color={waveColor(page.sections[i - 1], i - 1)!} />
                  ) : null}
                  {cierre ? null : <MotifLayer motif={motif} seed={29} />}
                  <div className={`${styles.shell} ${styles.finalInner}`}>
                    {cierre && esDelBanco(cierre.src) ? <span className={`${arte.enPortada} ${arte.enCierre}`}>Imagen ilustrativa</span> : null}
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
                            <img {...foto(p.src)} sizes={SIZES.tile} alt={p.alt} width={1920} height={1280} loading="lazy" decoding="async" />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </section>
              ),
              ];
            default:
              return null;
          }
          })()),
        ])}
        {autoGalleryAt === page.sections.length ? (
          <AutoGallery key="asi-se-vive" shots={shots} eventName={facts.eventName} />
        ) : null}
      </main>
    </AutoRoot>
  );
}

/** Lo de apoyo que no cabe en el teléfono sale solo en pantallas grandes. */
const guardar = (si: boolean, id: string, nodo: ReactNode): ReactNode =>
  si && nodo ? (
    <div key={`apoyo-${id}`} className={arte.sobraTelefono}>
      {nodo}
    </div>
  ) : (
    nodo
  );

/** «Lo que se vive» en fotos: una tarjeta por foto y, debajo, el resto de las atracciones en una fila corta. */
function Tarjetas({ t, tone }: { t: GrupoTarjetas; tone: string }) {
  return (
    <section className={`${styles.block} ${tone}`} aria-labelledby="se-vive-h">
      <div className={styles.shell}>
        <h2 id="se-vive-h" className={styles.h2}>
          {t.title}
        </h2>
        {t.lead ? <p className={styles.lead}>{t.lead}</p> : null}
        <ul className={arte.tarjetas} data-count={t.tarjetas.length} data-scroll-x="">
          {t.tarjetas.map((c) => (
            <li key={c.id} id={c.id} data-cartel={esCartel(c.image.src) ? '' : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...foto(c.image.src)} sizes={SIZES.tarjeta} alt={c.image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
              <div>
                <h3>{c.title}</h3>
                {c.text ? <p>{c.text}</p> : null}
              </div>
            </li>
          ))}
        </ul>
        {t.resto.length ? (
          <ul className={arte.resto}>
            {t.resto.map((it) => (
              <li key={it.name}>
                <span className={styles.factIcon}>
                  <AutoIcon3D name={it.icon} />
                </span>
                <span>
                  <strong>{it.name}</strong>
                  {it.blurb ? <span>{it.blurb}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

export function Stats({ s }: { s: StatsSection }) {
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

/** «Explora el sitio»: la portada lleva a cada ruta con una tarjeta (el sitio no es una sola página). */
function Explore({ preview, tone, fotos, corta }: { preview: string | null; tone: string; fotos: FotoSuelta[] | null; corta: boolean }) {
  const q = preview ? `?preview=${encodeURIComponent(preview)}` : '';
  const items = [
    { href: `/evento${q}`, title: 'El evento', text: 'Qué se vive, programa y para quién es.' },
    { href: `/como-llegar${q}`, title: 'Cómo llegar', text: 'Sede, formas de llegar y reglas de acceso.' },
    { href: `/preguntas${q}`, title: 'Preguntas', text: 'Respuestas sobre el evento y tu compra.' },
  ];
  return (
    <section className={`${styles.block} ${tone}`} aria-labelledby="explora-h">
      <div className={styles.shell}>
        <h2 id="explora-h" className={styles.h2}>
          Conoce más
        </h2>
        <ul className={fotos ? `${arte.tarjetas} ${arte.rutas}` : `${arte.ligas} ${corta ? arte.ligasCortas : ''}`} data-count={items.length} data-scroll-x={fotos ? '' : undefined}>
          {items.map((it, i) => (
            <li key={it.href}>
              {fotos ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...foto(fotos[i].src)} sizes={SIZES.tarjeta} alt={fotos[i].alt} width={1600} height={1067} loading="lazy" decoding="async" />
              ) : null}
              <div>
                <h3>
                  <Link href={it.href}>{it.title}</Link>
                </h3>
                <p>{it.text}</p>
              </div>
            </li>
          ))}
        </ul>
        {fotos ? <p className={arte.avisoGrupo}>Imágenes ilustrativas</p> : null}
      </div>
    </section>
  );
}

export function Highlights({ s, tone }: { s: HighlightsSection; tone: string }) {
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
                <AutoIcon3D name={it.icon} />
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

export function Title({ title, accent, id, className }: { title: string; accent: string; id: string; className: string }) {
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

export function Feature({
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
            <img {...foto(image.src)} sizes={SIZES.full} alt={image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
            {image.ref.asset === 'banco' ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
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
                  <AutoIcon3D name={f.icon} />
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

export function Schedule({ s, facts: sf, tone, shot }: { s: ScheduleSection; facts: PublicStorefront; tone: string; shot?: { src: string; alt: string } | null }) {
  const days = eventDays(sf.facts.startsAt, sf.facts.endsAt);
  const labels = new Map(s.entries.map((e) => [e.date, e.label]));
  // Un solo día con varias funciones: una pieza por función (antes solo se veía la última).
  const piezas =
    days.length === 1 && s.entries.length > 1
      ? s.entries.map((e) => ({ iso: days[0], label: e.label as string | undefined }))
      : days.map((iso) => ({ iso, label: labels.get(iso) }));
  if (!days.length) return null;
  const pocas = piezas.length <= 4 && piezas.every((x) => x.label);
  // En teléfono, con muchos días, solo se ven los que tienen rótulo (la página no pasa de 8 pantallas).
  const foldPlain = days.length > 7 && s.entries.some((e) => days.includes(e.date));
  return (
    <section id={s.id} className={`${styles.block} ${tone}`} aria-labelledby={`${s.id}-h`}>
      <div className={`${styles.shell} ${pocas && shot ? styles.funciones : ''}`}>
        {pocas && shot ? (
          <figure className={styles.stagePhoto}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...foto(shot.src)} sizes={SIZES.full} alt={shot.alt} width={1600} height={900} loading="lazy" decoding="async" />
            {/ilustrativa/.test(shot.alt) ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
          </figure>
        ) : null}
        <h2 id={`${s.id}-h`} className={styles.h2}>
          {s.title}
        </h2>
        {s.note ? (
          <p className={styles.stripNote}>
            <span className={styles.factIcon}>
              <AutoIcon3D name="calendar" />
            </span>
            {s.note}
          </p>
        ) : null}
        <ol className={styles.stripDays} data-pocas={pocas ? '' : undefined} aria-label={s.title}>
          {piezas.map(({ iso, label }) => {
            const d = new Date(`${iso}T12:00:00Z`);
            return (
              <li key={`${iso}-${label ?? ''}`} className={foldPlain && !label ? styles.dayPlain : undefined}>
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
  shot: { src: string; alt: string } | null;
}) {
  const offers = sf.facts.offers.filter((o) => o.available);
  const [main, ...others] = offers;
  // La lista es de toda la sección: en el boleto grande solo va lo que sí es suyo.
  const perks = (main ? perksForOffer(s.perks, main.name, offers.map((o) => o.name)) : s.perks).filter(
    (p) => !main?.description || !yaDicho(p, [main.description]),
  );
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
                <img {...foto(shot.src)} sizes={SIZES.full} alt={shot.alt} width={1920} height={1280} loading="lazy" decoding="async" />
                <figcaption>{esDelBanco(shot.src) ? 'Imagen ilustrativa' : sf.facts.eventName}</figcaption>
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
              {perks.length ? (
                <ul className={styles.stubPerks}>
                  {perks.map((perk) => (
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
                    <AutoIcon3D name="ticket" />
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
                    <AutoIcon3D name="calendar" />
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
  reglas,
}: {
  s: ArriveSection;
  sf: PublicStorefront;
  image: { src: string; ref: PageImageRef } | null;
  tone: string;
  shot: Shot | null;
  /** Reglas de acceso que «Cómo llegar» deja a la portada. */
  reglas: string[];
}) {
  const v = sf.facts.venue;
  const mapQuery = v && v.name && !/por anunciar/i.test(v.name) ? [v.name, v.address, v.city, v.state].filter(Boolean).join(', ') : '';
  const mapHref = v?.mapsUrl || (mapQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}` : '');
  // El rótulo del lugar va encima de la foto: un cartel (ya trae letras) no sirve ahí.
  const conFoto = image && !esCartel(image.src) ? image : null;
  const cardPhoto = conFoto ? { src: conFoto.src, alt: conFoto.ref.alt } : shot ? { src: shot.src, alt: shot.alt } : null;
  return (
    <section id={s.id} className={`${styles.block} ${tone}`} aria-labelledby={`${s.id}-h`}>
      <div className={`${styles.shell} ${styles.arriveGrid} ${styles.llegada}`}>
        <div>
          <h2 id={`${s.id}-h`} className={styles.h2}>
            {s.title}
          </h2>
          <ul className={styles.arriveList}>
            <li>
              <span className={styles.factIcon}>
                <AutoIcon3D name="pin" />
              </span>
              <span>
                <strong>{v?.name ?? 'Sede por anunciar'}</strong>
                {v ? [v.address, v.city].filter(Boolean).join(', ') : null}
              </span>
            </li>
            {s.hours ? (
              <li>
                <span className={styles.factIcon}>
                  <AutoIcon3D name="clock" />
                </span>
                <span>
                  <strong>{s.hours}</strong>
                </span>
              </li>
            ) : null}
            {s.transport ? (
              <li>
                <span className={styles.factIcon}>
                  <AutoIcon3D name="bus" />
                </span>
                <span>
                  <strong>{s.transport}</strong>
                </span>
              </li>
            ) : null}
          </ul>
        </div>
        <figure className={styles.llegadaMapa}>
          {mapHref && (cardPhoto || !image) ? (
            // Tarjeta del lugar: foto del evento con el alfiler y el enlace al mapa. Sin iframe: no pesa,
            // no atrapa el dedo en el teléfono y siempre se ve completa.
            <a className={`${styles.arriveMap} ${cardPhoto ? '' : styles.arriveMapDrawn}`} data-mapa="" href={mapHref} target="_blank" rel="noreferrer noopener">
              {cardPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...foto(cardPhoto.src)} sizes={SIZES.full} alt={cardPhoto.alt} width={1920} height={1280} loading="lazy" decoding="async" />
              ) : (
                // Sin foto del lugar: el plano dibujado con el alfiler, nunca solo un botón.
                <MapArt />
              )}
              <span className={styles.arriveMapChip}>
                <AutoIcon name="pin" />
                <span>
                  <strong title={v?.name ?? undefined}>{v?.name ?? 'La sede'}</strong>
                  <span>
                    Abrir en el mapa <span aria-hidden="true">→</span>
                  </span>
                </span>
              </span>
            </a>
          ) : (
            <>
              {image ? (
                <figure className={styles.arrivePhoto}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...foto(image.src)} sizes={SIZES.full} alt={image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
                </figure>
              ) : null}
              {mapHref ? (
                <a className={styles.ctaGhost} href={mapHref} target="_blank" rel="noreferrer noopener">
                  Abrir en el mapa <span aria-hidden="true">→</span>
                </a>
              ) : null}
            </>
          )}
        </figure>
        {s.notice || reglas.length ? (
          <aside className={styles.avisos}>
            <details>
<summary><h3>Avisos importantes</h3></summary>
            <ul>
              {[s.notice, ...reglas].filter(Boolean).map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
</details>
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
    if (!ref || !ref.asset.startsWith('photo:') || !assets[ref.asset] || out.has(ref.asset) || esCartel(assets[ref.asset])) return;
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
                {...foto(p.src)}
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
