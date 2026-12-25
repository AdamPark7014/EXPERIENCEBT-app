import Link from 'next/link';
import type { ReactNode } from 'react';
import { atraccionDe, atraccionesSinRepetir, dicenLoMismo, EMPTY_PAGE_INFO, eventDays, fitWords, PAGE_LIMITS, repartirHistoria, repartirPreguntas, repartirReglas, soloRepiteHoras, type AutoIcon as IconName, type PageImageRef, type PageInfo, type StorefrontPage } from '@boletera/shared';
import { formatPrice } from '@/lib/event-config';
import { isoDateAttr } from '@/lib/format';
import { scheduleLabel, showtimesLabel, type PublicStorefront } from '@/lib/tenant-page';
import { preguntasDeDatos } from './AutoContenido';
import { AutoIcon3D } from './AutoIcon';
import { AMBIENTE, Gallery, HighlightsList, Lineup } from './AutoExtras';
import { Schedule, Stats } from './AutoHome';
import { AutoRoot, autoScene, type AutoRouteKey } from './AutoRoot';
import { MapArt, SceneArt, SceneGlyph } from './AutoScenes';
import base from './AutoHome.module.scss';
import styles from './AutoPages.module.scss';
import { aLas, aTodoLoAncho, diaLargo, esDeNoche, esFoto, fechaLarga, horaDeInicio, renglones, textoDelEvento } from './arte';
import arte from './Arte.module.scss';
import { bancoAncho, bancoDe, esCartel, esDelBanco, foto, fotoChica, SIZES, type Shot } from './photo';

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

/**
 * Fotos de una ruta, cada una una sola vez (24-12-2026). La cabecera lleva la misma foto que su tarjeta de «Conoce más» en
 * la portada, salvo que el cliente tenga una foto que la portada no usó. Para las secciones: primero las del cliente,
 * luego el banco. Los carteles no entran: traen letras y no se recortan.
 */
function fotosDeRuta(sf: PublicStorefront, page: StorefrontPage, tarjeta: number) {
  const usadas = new Map(
    [page.hero.image, ...page.sections.map((x) => (x as { image?: PageImageRef | null }).image ?? null)]
      .filter((r): r is PageImageRef => Boolean(r))
      .map((r) => [r.asset, r.alt]),
  );
  const propias = Object.keys(sf.assets)
    .filter((k) => k.startsWith('photo:') && !esCartel(sf.assets[k]))
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  const shot = (k: string): Shot => ({ src: sf.assets[k], alt: usadas.get(k) || `Ambiente de ${sf.facts.eventName}` });
  const libres = propias.filter((k) => !usadas.has(k)).map(shot);
  const scene = autoScene(sf, page);
  const todas = bancoDe(scene, textoDelEvento(sf, page), !propias.length && !usadas.size);
  const banco = todas.map((_, i) => todas[(tarjeta - 1 + i) % todas.length]);
  // Una foto libre por ruta (1, 2 y 4 → primera, segunda y tercera): si no alcanza, la de su tarjeta; así no abren todas igual.
  // A todo lo ancho solo va una que lo aguante.
  const propiaCabeza = libres.filter((s) => aTodoLoAncho(s.src))[Math.min(tarjeta, 3) - 1];
  if (propiaCabeza) libres.splice(libres.indexOf(propiaCabeza), 1);
  const cabeza = propiaCabeza ?? banco.splice(Math.max(0, banco.findIndex((b) => bancoAncho(b.src))), 1)[0];
  const fila = [...libres, ...propias.filter((k) => usadas.has(k)).map(shot), ...banco];
  return {
    cabeza,
    /** La siguiente foto sin repetir; null si ya no hay. */
    otra: (): Shot | null => fila.shift() ?? null,
    quedan: () => fila.length,
    /** Para lo que va a todo lo ancho: el banco mide 3200 px y una foto subida, 1920. */
    ancha: (): Shot => {
      const b = fila.findLastIndex((f) => esDelBanco(f.src) && bancoAncho(f.src));
      if (b !== -1) return fila.splice(b, 1)[0];
      const k = fila.findIndex((f) => aTodoLoAncho(f.src));
      return k === -1 ? cabeza : fila.splice(k, 1)[0];
    },
    /** Aparta una foto que la sección ya trae para que no salga otra vez. */
    usar: (src: string) => {
      const k = fila.findIndex((f) => f.src === src);
      if (k !== -1) fila.splice(k, 1);
    },
  };
}

function Foto({ shot, className, sizes = SIZES.cover }: { shot: Shot; className: string; sizes?: string }) {
  return (
    <figure className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...foto(shot.src)} sizes={sizes} alt={shot.alt} width={1440} height={960} loading="lazy" decoding="async" />
      {esDelBanco(shot.src) ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
    </figure>
  );
}

/** El dibujo de la escena cuando ya no hay foto que quede con el evento: mejor un dibujo que repetir o mentir. */
function Dibujo({ sf, page, crowd = false, className }: { sf: PublicStorefront; page: StorefrontPage; crowd?: boolean; className: string }) {
  return (
    <figure className={`${className} ${styles.dibujo}`}>
      <SceneArt scene={autoScene(sf, page)} crowd={crowd} />
    </figure>
  );
}

/** «Boletos desde $X» o, con un solo precio, «Comprar · $X». */
function textoBoton(sf: PublicStorefront, salesOpen: boolean): string {
  const precios = sf.facts.offers.filter((o) => o.available).map((o) => o.price);
  if (!precios.length) return 'Ver boletos';
  const desde = formatPrice(Math.min(...precios));
  return precios.length > 1 ? `Boletos desde ${desde}` : `${salesOpen ? 'Comprar' : 'Ver boletos'} · ${desde}`;
}

/** Cabecera de ruta: la foto a sangre de la portada (`Arte.module.scss`), más baja, con el título y sus datos. */
function PageHead({ photo, title, strong = '', lead = '', boton }: { photo: Shot; title: string | string[]; strong?: string; lead?: string; boton: string }) {
  return (
    <section aria-label="Encabezado" className={`${arte.arte} ${styles.cabeza}`} data-arte="">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={arte.arteOrillas} src={fotoChica(photo.src)} alt="" aria-hidden="true" width={64} height={64} loading="lazy" decoding="async" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={arte.arteFoto} {...foto(photo.src)} sizes={SIZES.cover} alt={photo.alt} width={1920} height={1280} fetchPriority="high" decoding="async" />
      <div className={arte.arteCopy}>
        {esDelBanco(photo.src) ? <span className={arte.enPortada}>Imagen ilustrativa</span> : null}
        <h1 className={`${arte.arteTitulo} ${styles.cabezaTitulo}`}>
          {typeof title === 'string' ? title : title.map((t) => <span key={t}>{t} </span>)}
        </h1>
        <p className={`${arte.arteDatos} ${styles.cabezaDatos}`}>
          {strong ? <strong>{strong}</strong> : null}
          {lead ? <span>{lead}</span> : null}
        </p>
        {/* Solo teléfono: la barra de compra sale cuando este botón deja de verse. */}
        <Link href="/boletos" className={`${base.ctaPrimary} ${styles.cabezaBoton}`} data-cta-cabecera="">
          {boton}
        </Link>
      </div>
    </section>
  );
}

/** Tarjetas con foto a sangre, las de «Conoce más» de la portada: con enlace (atajos) o sin él (pasos). */
function Tarjetas({ items, ordered = false }: { items: { title: string; detail: string; href?: string; shot: Shot | null }[]; ordered?: boolean }) {
  const Lista = ordered ? 'ol' : 'ul';
  const conFoto = items.every((it) => it.shot);
  return (
    <>
      <Lista className={conFoto ? `${arte.tarjetas} ${arte.rutas} ${styles.cuatro}` : arte.ligas} data-count={items.length} data-scroll-x={conFoto ? '' : undefined}>
        {items.map((it) => (
          <li key={it.title}>
            {conFoto && it.shot ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img {...foto(it.shot.src)} sizes={SIZES.tarjeta} alt={it.shot.alt} width={1600} height={1067} loading="lazy" decoding="async" />
            ) : null}
            <div>
              <h3>{it.href ? <Link href={it.href}>{it.title}</Link> : it.title}</h3>
              <p>{it.detail}</p>
            </div>
          </li>
        ))}
      </Lista>
      {conFoto && items.some((it) => it.shot && esDelBanco(it.shot.src)) ? <p className={arte.avisoGrupo}>Imágenes ilustrativas</p> : null}
    </>
  );
}

/** A dónde seguir desde una ruta interior: en el teléfono el menú está guardado y la página terminaba sin otra salida que comprar. */
function SiguePorAqui({ items, shot, tone }: { items: { href: string; title: string; detail: string; icon: IconName }[]; shot: Shot | null; tone: string }) {
  return (
    <section className={`${base.block} ${tone}`} aria-labelledby="sigue-h">
      <div className={base.shell}>
        <h2 id="sigue-h" className={base.h2}>
          Sigue por aquí
        </h2>
        <div className={shot ? styles.viaje : undefined}>
          {shot ? <Foto shot={shot} className={styles.viajeFoto} /> : null}
          <ul className={`${styles.cards} ${styles.enlaces}`} data-count={shot ? 1 : items.length}>
            {items.map((it) => (
              <li key={it.href}>
                <span className={base.factIcon}>
                  <AutoIcon3D name={it.icon} />
                </span>
                <h3>
                  <Link href={it.href}>{it.title}</Link>
                </h3>
                <p>{it.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Cierre común, igual que el de la portada: una foto a sangre, el botón de boletos y la liga a la ruta que sigue. */
function PageCta({ sf, salesOpen, next, photo }: { sf: PublicStorefront; salesOpen: boolean; next: { href: string; label: string }; photo: Shot }) {
  const place = sf.facts.venue ? `${sf.facts.venue.name}, ${sf.facts.venue.city}` : '';
  return (
    <section className={`${base.final} ${arte.cierre} ${styles.cierreRuta}`} aria-labelledby="cierre-h">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={arte.cierreFoto} {...foto(photo.src)} sizes={SIZES.cover} alt={photo.alt} width={1920} height={1280} loading="lazy" decoding="async" />
      <div className={`${base.shell} ${base.finalInner}`}>
        {esDelBanco(photo.src) ? <span className={`${arte.enPortada} ${arte.enCierre}`}>Imagen ilustrativa</span> : null}
        <h2 id="cierre-h" className={base.finalTitle}>
          {salesOpen ? 'Aparta tu lugar' : 'Conoce los boletos'}
        </h2>
        <p className={base.finalMeta}>
          {[scheduleLabel(sf.facts.startsAt, sf.facts.endsAt, sf.facts.showtimes), place].filter(Boolean).join(' · ')}
        </p>
        <div className={styles.ctaBtns}>
          <Link href="/boletos" className={base.ctaPrimary}>
            {textoBoton(sf, salesOpen)}
          </Link>
          <Link href={next.href} className={arte.arteOtro}>
            {next.label}
          </Link>
        </div>
      </div>
    </section>
  );
}

function Frame({ sf, page, salesOpen, preview, active, head, children }: Props & { active: AutoRouteKey; head: ReactNode; children: ReactNode }) {
  return (
    <AutoRoot sf={sf} page={page} salesOpen={salesOpen} active={active} preview={preview} sobreArte>
      {head}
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
    // El día es el de México: a las 6 p. m. en UTC ya es mañana.
    const d = new Date(`${isoDateAttr(facts.startsAt)}T12:00:00Z`);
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
  const propios = repartirHistoria(page, false).ruta;
  const about = propios.length ? propios : [page.hero.intro].filter(Boolean);
  const fotos = fotosDeRuta(sf, page, 1);
  // La foto de las atracciones se aparta primero: es la suya, no una al azar.
  const deAtracciones = page.sections.find((x) => x.type === 'highlights');
  // Con párrafos y programa propios, la ruta no vuelve a poner las atracciones: ya salieron en la portada.
  const yaEnPortada = info.about.length > 1 && info.program.length > 1;
  const propia = !yaEnPortada && deAtracciones?.type === 'highlights' && deAtracciones.image ? sf.assets[deAtracciones.image.asset] : undefined;
  if (propia) fotos.usar(propia);
  const photo = fotos.otra() ?? fotos.cabeza;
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
  // Una ficha vieja puede traer de más: se quedan las frases completas que caben; si no cierra en punto, va entero.
  const corto = fitWords(info.audience ?? '', PAGE_LIMITS.audienceWords);
  const paraQuien = /[.!?]$/.test(corto) ? corto : info.audience;
  const tipos = [...new Set(facts.offers.filter((o) => o.available).map((o) => o.name))];
  const organiza = !info.host && facts.orgName && facts.orgName.trim().toLocaleLowerCase('es-MX') !== facts.eventName.trim().toLocaleLowerCase('es-MX') ? facts.orgName : '';
  const quick: { icon: IconName; label: string; value: string }[] = [
    {
      icon: 'calendar',
      label: 'Cuándo',
      value: [scheduleLabel(facts.startsAt, facts.endsAt, facts.showtimes), (facts.showtimes ?? []).length ? '' : diaLargo(facts) && horaDeInicio(facts)].filter(Boolean).join(' · '),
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
    ...(facts.offers.some((o) => o.available)
      ? [
          {
            icon: 'ticket' as const,
            label: 'Boletos',
            value: `Desde ${formatPrice(Math.min(...facts.offers.filter((o) => o.available).map((o) => o.price)))}${tipos.length > 1 && tipos.length <= 4 ? `: ${tipos.slice(0, -1).join(', ')} y ${tipos[tipos.length - 1]}` : ''}`,
          },
        ]
      : []),
    ...(organiza ? [{ icon: 'star' as const, label: 'Organiza', value: organiza }] : []),
    // Al final, porque es el texto más largo: si no, el renglón corto dejaba un hueco antes de la sección que sigue.
    ...(info.audience ? [{ icon: 'family' as const, label: 'Para quién', value: paraQuien }] : []),
  ];
  const dayLabel = (iso: string) => {
    const d = new Date(`${iso}T12:00:00Z`);
    return `${WEEKDAY.format(d).replace('.', '')} ${d.getUTCDate()}`;
  };
  const photos = Object.keys(sf.assets)
    .filter((k) => k.startsWith('photo:'))
    .map((k) => sf.assets[k]);
  const stats = info.stats.length >= 3 ? info.stats : factStats(sf);
  const offers = facts.offers.slice(0, 4);
  const host = info.host;
  const hostName = sf.brand.name || facts.orgName;
  const fotoPrograma = program.length > 1 ? fotos.otra() : null;
  const suelta = propia || !deAtracciones || yaEnPortada ? null : fotos.otra();
  const cierre = fotos.ancha();
  const fotoBoletos = offers.length ? fotos.otra() : null;
  // Mosaico de cuatro fotos que no salieron arriba; si no alcanzan o la página ya trae su galería, no se pone.
  const galeria = page.sections.some((x) => x.type === 'gallery') ? [] : Array.from({ length: 4 }, () => fotos.otra()).filter((x): x is Shot => Boolean(x));
  // Quién lo presenta: su propio cartel, completo; sin cartel, una foto que nadie más usó.
  const cartel = sf.assets.cover;
  const fotoHost: Shot | null = !host
    ? null
    : cartel
      ? { src: cartel, alt: page.hero.image?.asset === 'cover' ? page.hero.image.alt : `Cartel de ${facts.eventName}` }
      : fotos.otra();
  // Lo que cada boleto ya dice abajo no se repite en las atracciones.
  const dichos = offers.map((o) => `${o.name}: ${o.description ?? ''}`);
  // Alterna fondos sin dos iguales seguidos: si hay «Quién lo presenta» (suave), lo que sigue empieza en blanco.
  let tone = host ? 1 : 0;
  const nextTone = () => (tone++ % 2 === 0 ? base.toneSoft : base.toneBase);
  return (
    <Frame
      sf={sf}
      page={page}
      salesOpen={salesOpen}
      preview={preview}
      active="evento"
      head={
        <PageHead
          photo={fotos.cabeza}
          boton={textoBoton(sf, salesOpen)}
          title={renglones(page.hero.titleLight, page.hero.titleBold)}
          strong={fechaLarga(facts)}
          lead={facts.venue ? `${facts.venue.name}, ${facts.venue.city}` : ''}
        />
      }
    >
      <Stats s={{ type: 'stats', id: 'en-numeros', items: stats, note: '' }} />

      <section className={base.block} aria-labelledby="ruta-acerca-h">
        <div className={`${base.shell} ${styles.aboutGrid}`}>
          <div>
            <h2 id="ruta-acerca-h" className={base.h2}>
              De qué se trata
            </h2>
            {about.map((p, i) => (
              <div key={p}>
                <p className={styles.para}>{p}</p>
                {i === 0 ? (
                  <figure className={`${styles.aboutArt} ${styles.aboutArtPhone}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img {...foto(photo.src)} sizes={SIZES.cover} alt={photo.alt} width={1440} height={960} loading="eager" decoding="async" />
                    {esDelBanco(photo.src) ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
                  </figure>
                ) : null}
              </div>
            ))}
            <ul className={styles.quick}>
              {quick.map((q) => (
                <li key={q.label}>
                  <span className={base.factIcon}>
                    <AutoIcon3D name={q.icon} />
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
            <img {...foto(photo.src)} sizes={SIZES.cover} alt={photo.alt} width={1440} height={960} loading="eager" decoding="async" />
            {esDelBanco(photo.src) ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
          </figure>
        </div>
      </section>

      {host ? (
        <section className={`${base.block} ${base.toneSoft}`} aria-labelledby="ruta-host-h">
          <div className={`${base.shell} ${styles.hostGrid}`} data-foto={fotoHost ? '' : undefined}>
            {/* Con foto no va el logo: ya está en el encabezado y a veces es la misma imagen. */}
            {fotoHost ? null : (
              <span className={styles.hostMark} aria-hidden="true">
                {sf.brand.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sf.brand.logoUrl} alt="" width={160} height={160} />
                ) : (
                  <SceneGlyph scene={scene} />
                )}
              </span>
            )}
            <div>
              <Kicker>Quién lo presenta</Kicker>
              <h2 id="ruta-host-h" className={`${base.h2} ${hostName.length > 24 ? styles.nombreLargo : ''}`}>
                {hostName}
              </h2>
              <p className={styles.para}>{host}</p>
            </div>
            {fotoHost ? (
              <figure className={styles.hostFoto} data-cartel={cartel && !esFoto(cartel) ? '' : undefined}>
                {/* La del banco llena el marco: no lleva fondo difuminado. */}
                {esDelBanco(fotoHost.src) ? null : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fotoChica(fotoHost.src)} alt="" aria-hidden="true" width={64} height={64} loading="lazy" decoding="async" />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...foto(fotoHost.src)} sizes={SIZES.tile} alt={fotoHost.alt} width={1440} height={960} loading="lazy" decoding="async" />
                {esDelBanco(fotoHost.src) ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
              </figure>
            ) : null}
          </div>
        </section>
      ) : null}

      {page.sections.map((s) => {
        switch (s.type) {
          case 'highlights': {
            // La portada ya enseñó las atracciones en tarjetas; aquí van en lista con su foto.
            const im = propia && s.image ? { src: propia, ref: s.image } : null;
            const mas = im ? null : suelta;
            if (yaEnPortada) return null;
            const items = atraccionesSinRepetir(s.items, dichos, s.image ? atraccionDe(s.items, s.image.alt) : -1);
            return <HighlightsList key={s.id} s={{ ...s, items }} image={im ?? (mas ? { src: mas.src, ref: { asset: 'ruta', alt: mas.alt } } : null)} tone={nextTone()} />;
          }
          case 'lineup':
            return <Lineup key={s.id} s={s} dayLabel={dayLabel} />;
          case 'schedule':
            // Un solo día: el programa de abajo ya cuenta las funciones; el calendario las repetiría.
            return program.length > 1 && eventDays(facts.startsAt, facts.endsAt).length === 1 ? null : <Schedule key={s.id} s={s} facts={sf} tone={nextTone()} shot={fotos.otra()} />;
          case 'gallery':
            return photos.length >= 3 ? <Gallery key={s.id} s={s} photos={photos} eventName={facts.eventName} /> : null;
          default:
            return null;
        }
      })}

      {program.length > 1 ? (
        <section className={`${base.block} ${nextTone()}`} aria-labelledby="ruta-programa-h">
          <div className={base.shell}>
            <h2 id="ruta-programa-h" className={base.h2}>
              {esDeNoche(facts) ? 'Así va la noche' : 'Así va el día'}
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
              {fotoPrograma ? <Foto shot={fotoPrograma} className={styles.dayArt} /> : <Dibujo sf={sf} page={page} className={styles.dayArt} />}
            </div>
          </div>
        </section>
      ) : null}

      {offers.length ? (
        <section className={`${base.block} ${nextTone()}`} aria-labelledby="ruta-precios-h">
          <div className={base.shell}>
            <h2 id="ruta-precios-h" className={base.h2}>
              Elige tu boleto
            </h2>
            <div className={styles.precios}>
              {fotoBoletos ? <Foto shot={fotoBoletos} className={styles.dayArt} sizes={SIZES.full} /> : <Dibujo sf={sf} page={page} crowd className={styles.dayArt} />}
              <ul className={styles.offers} data-count={offers.length}>
                {offers.map((o) => (
                  <li key={`${o.zone}-${o.name}`} data-off={o.available ? undefined : ''}>
                    <span className={base.factIcon}>
                      <AutoIcon3D name={/ni[ñn]|infant/i.test(o.name) ? 'kids' : /vip|prefer|oro/i.test(o.name) ? 'star' : 'ticket'} />
                    </span>
                    <h3>{o.name}</h3>
                    <p className={styles.offerPrice}>{formatPrice(o.price)}</p>
                    <p>{o.description || (o.available ? 'Entrada con código QR a tu correo.' : 'Agotado por ahora.')}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {galeria.length === 4 ? (
        <Gallery
          s={galeria.every((g) => esDelBanco(g.src)) && !photos.length ? AMBIENTE : { type: 'gallery', id: 'asi-se-vive', navLabel: 'Fotos', title: 'Así se vive', lead: galeria.some((g) => /ilustrativa/.test(g.alt)) ? 'Algunas fotos son ilustrativas del ambiente.' : '' }}
          photos={galeria}
          eventName={facts.eventName}
        />
      ) : null}

      <PageCta sf={sf} salesOpen={salesOpen} photo={cierre} next={{ href: withPreview('/como-llegar', preview), label: 'Cómo llegar' }} />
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
  const suyas = repartirReglas(info.rules, a?.notice ?? '').ruta;
  const rules = [
    ...suyas,
    ...BASE_RULES.filter((r) => !suyas.some((x) => x.toLowerCase().includes('qr') && r.toLowerCase().includes('qr'))),
    'Lleva el celular con batería: ahí van tus boletos.',
    'Si compraste para varias personas, ten a la mano un código por cada una.',
  ].slice(0, 8);
  const times = showtimesLabel(facts.showtimes ?? []);
  const empieza = diaLargo(facts) ? horaDeInicio(facts) : '';
  // La frase del horario sale una vez: si aconseja cuándo llegar, en el paso 3; si solo repite las horas de arriba, no sale.
  const horario = a?.hours && !soloRepiteHoras(a.hours, facts.showtimes ?? []) ? a.hours : '';
  const consejo = /(?<!\p{L})(?:llega|llegar|antes)(?!\p{L})/iu.test(horario) ? horario : '';
  const horarioSede = consejo ? '' : horario;
  const fotos = fotosDeRuta(sf, page, 2);
  if (photo) fotos.usar(photo.src);
  const viaje = fotos.otra();
  const cierre = fotos.ancha();
  const doorShot = fotos.otra() ?? fotos.cabeza;
  // Si las formas de llegar solo vuelven a dar la sede, van en la misma sección: una vez el lugar y debajo cómo llegar.
  const juntas = dicenLoMismo(
    [v?.name, v?.address, v?.city, horarioSede].map((x) => x ?? ''),
    transport.flatMap((t) => [t.title, t.detail]),
  );
  const steps: { title: string; detail: string }[] = [
    { title: '1. Compra en línea', detail: 'Elige tu boleto y paga aquí mismo, en el sitio oficial del evento.' },
    { title: '2. Recibe tu QR', detail: 'Llega a tu correo al confirmarse el pago y queda guardado en tu cuenta.' },
    { title: '3. Llega con margen', detail: consejo || 'Calcula 30 minutos antes de la hora de inicio.' },
    { title: '4. Muestra tu QR', detail: 'Desde el celular, con el brillo arriba. Cada código entra una vez.' },
  ];
  const alcanza = fotos.quedan() >= steps.length;
  const pasos = steps.map((st) => ({ ...st, shot: alcanza ? fotos.otra() : null }));
  const fotoSigue = fotos.otra();
  const formas = (
    <div className={styles.viaje}>
      {viaje ? <Foto shot={viaje} className={styles.viajeFoto} /> : <Dibujo sf={sf} page={page} crowd className={styles.viajeFoto} />}
      <ul className={styles.cards} data-count={1}>
        {transport.map((t) => (
          <li key={t.title}>
            <span className={base.factIcon}>
              <AutoIcon3D name={TRANSPORT_ICON.find(([re]) => re.test(t.title))?.[1] ?? 'pin'} />
            </span>
            <h3>{t.title}</h3>
            <p>{t.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
  // Alterna los fondos aunque falte una sección.
  let tono = 1;
  const otroTono = () => (tono++ % 2 === 0 ? base.toneSoft : base.toneBase);
  return (
    <Frame
      sf={sf}
      page={page}
      salesOpen={salesOpen}
      preview={preview}
      active="llegar"
      head={
        <PageHead
          photo={fotos.cabeza}
          boton={textoBoton(sf, salesOpen)}
          title="Cómo llegar"
          strong={v?.name ?? 'Sede por anunciar'}
          lead={v ? [v.address, v.city].filter(Boolean).join(', ') : 'En cuanto se confirme la sede la verás aquí.'}
        />
      }
    >
      <section className={base.block} aria-labelledby="sede-h">
        <div className={`${base.shell} ${styles.venueGrid}`}>
          <figure className={styles.venueMap}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                {...foto(photo.src)}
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
            <h2 id="sede-h" className={base.h2}>
              {juntas ? 'La sede y cómo llegar' : 'La sede'}
            </h2>
            <ul className={base.arriveList}>
              <li>
                <span className={base.factIcon}>
                  <AutoIcon3D name="pin" />
                </span>
                <span>
                  <strong>{v?.name ?? 'Sede por anunciar'}</strong>
                  {v ? [v.address, v.city].filter(Boolean).join(', ') : null}
                </span>
              </li>
              <li>
                <span className={base.factIcon}>
                  <AutoIcon3D name="calendar" />
                </span>
                <span>
                  <strong>{scheduleLabel(facts.startsAt, facts.endsAt)}</strong>
                  {times ? ((facts.showtimes ?? []).length > 1 ? `Funciones: ${times}` : `Empieza ${aLas(times)}`) : empieza ? `Empieza ${aLas(empieza)}` : null}
                </span>
              </li>
              {horarioSede ? (
                <li>
                  <span className={base.factIcon}>
                    <AutoIcon3D name="clock" />
                  </span>
                  <span>
                    <strong>{horarioSede}</strong>
                  </span>
                </li>
              ) : null}
            </ul>
            {mapHref ? (
              <a className={base.ctaGhost} href={mapHref} target="_blank" rel="noreferrer noopener">
                Abrir en el mapa <span aria-hidden="true">→</span>
              </a>
            ) : null}
          </div>
        </div>
        {juntas ? <div className={base.shell}>{formas}</div> : null}
      </section>

      <section className={`${base.block} ${base.toneSoft}`} aria-labelledby="pasos-h">
        <div className={base.shell}>
          <h2 id="pasos-h" className={base.h2}>
            De la compra a la puerta
          </h2>
          <Tarjetas ordered items={pasos} />
        </div>
      </section>

      {juntas ? null : (
        <section className={`${base.block} ${otroTono()}`} aria-labelledby="rutas-h">
          <div className={base.shell}>
            <h2 id="rutas-h" className={base.h2}>
              Formas de llegar
            </h2>
            {formas}
          </div>
        </section>
      )}

      {info.services.length ? (
        <section className={`${base.block} ${otroTono()}`} aria-labelledby="servicios-h">
          <div className={base.shell}>
            <h2 id="servicios-h" className={base.h2}>
              Servicios
            </h2>
            <ul className={styles.services} data-count={info.services.length}>
              {info.services.map((sv) => (
                <li key={sv.title}>
                  <span className={base.factIcon}>
                    <AutoIcon3D name={SERVICE_ICON.find(([re]) => re.test(`${sv.title} ${sv.detail}`))?.[1] ?? 'sparkle'} />
                  </span>
                  <h3>{sv.title}</h3>
                  <p>{sv.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className={`${base.block} ${otroTono()}`} aria-labelledby="reglas-h">
        <div className={`${base.shell} ${styles.rulesGrid}`}>
          <div>
            <h2 id="reglas-h" className={base.h2}>
              Antes de entrar
            </h2>
            <p className={base.lead}>Lo que conviene saber para que la entrada sea rápida.</p>
            <Foto shot={doorShot} className={styles.rulesArt} />
          </div>
          <ul className={styles.rules}>
            {rules.map((r) => (
              <li key={r}>
                <span className={base.factIcon} aria-hidden="true">
                  <AutoIcon3D name={RULE_ICON.find(([re]) => re.test(r))?.[1] ?? 'shield'} />
                </span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <SiguePorAqui
        tone={otroTono()}
        shot={fotoSigue}
        items={[
          { href: withPreview('/evento', preview), title: 'El evento', detail: 'De qué se trata, programa y precios.', icon: 'star' },
          { href: withPreview('/preguntas', preview), title: 'Preguntas', detail: 'Lo que más nos preguntan antes de comprar.', icon: 'info' },
          { href: '/cuenta', title: 'Mis boletos', detail: 'Ten tu código QR a la mano antes de salir.', icon: 'qr' },
        ]}
      />

      <PageCta
        sf={sf}
        salesOpen={salesOpen}
        photo={cierre}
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
    a: 'No. Cada código QR entra una sola vez y cambia cada 15 segundos, así que una captura de pantalla no sirve.',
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
    q: '¿No me llegó el correo?',
    a: (
      <>
        Revisa la carpeta de correo no deseado. Si no está, entra a <Link href="/cuenta">tu cuenta</Link> con el mismo correo de la compra:
        ahí están tus boletos.
      </>
    ),
  },
  {
    q: '¿Puedo comprar para varias personas a la vez?',
    a: 'Sí. Cada boleto trae su propio código QR: pueden entrar juntos con los tuyos o le pasas el suyo a cada quien.',
  },
  {
    q: '¿Y si ese día no traigo mi celular?',
    a: 'Abre tu cuenta desde otro teléfono con el correo de la compra. Tus boletos siguen ahí, con su código QR.',
  },
];

const HELP: { href: string; title: string; detail: string }[] = [
  { href: '/cuenta', title: 'Mis boletos', detail: 'Tus códigos QR y transferencias.' },
  { href: '/boletos', title: 'Comprar boletos', detail: 'Precios, zonas y funciones disponibles.' },
  { href: '/como-llegar', title: 'Cómo llegar', detail: 'Sede, transporte y reglas de entrada.' },
  { href: '/ayuda', title: 'Centro de ayuda', detail: 'Pagos, cambios y problemas con tu compra.' },
];

export function AutoFaqPage({ sf, page, salesOpen, preview = null }: Props) {
  const info = infoOf(page);
  const arrive = page.sections.find((s) => s.type === 'arrive');
  const a = arrive && arrive.type === 'arrive' ? arrive : null;
  const reparto = repartirPreguntas(a?.faq ?? [], info.faq);
  // Fecha, lugar y precio: los que la portada no alcanzó a contestar.
  const deDatos = preguntasDeDatos(sf, [...reparto.portada, ...info.faq]).slice(Math.max(0, 6 - reparto.portada.length));
  const eventFaq = [...reparto.ruta, ...deDatos];
  const fotos = fotosDeRuta(sf, page, 4);
  const cierre = fotos.ancha();
  // Primero las cuatro tarjetas de ayuda; lo que sobre va a las secciones.
  const alcanza = fotos.quedan() >= HELP.length;
  const sobra = () => (!alcanza || fotos.quedan() > HELP.length ? fotos.otra() : null);
  const fotoEvento = eventFaq.length ? sobra() : null;
  const fotoCompra = sobra();
  const fotoSegura = sobra();
  const group = (id: string, title: string, lead: string, items: { q: string; a: ReactNode }[], tone: string, shot: Shot | null, crowd = false) =>
    items.length ? (
      <section className={`${base.block} ${tone}`} aria-labelledby={`${id}-h`}>
        <div className={base.shell}>
          <h2 id={`${id}-h`} className={base.h2}>
            {title}
          </h2>
          <p className={base.lead}>{lead}</p>
          <div className={styles.faqFoto} data-id={id}>
            {shot ? <Foto shot={shot} className={styles.dayArt} sizes={SIZES.full} /> : <Dibujo sf={sf} page={page} crowd={crowd} className={styles.dayArt} />}
            <ul className={`${base.faq} ${styles.lista}`}>
              {/* La primera abierta: la ruta se lee sin tocar nada. */}
              {items.map((f, i) => (
                <li key={f.q}>
                  <details open={i === 0}>
                    <summary>{f.q}</summary>
                    <p>{f.a}</p>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    ) : null;
  return (
    <Frame
      sf={sf}
      page={page}
      salesOpen={salesOpen}
      preview={preview}
      active="preguntas"
      head={<PageHead photo={fotos.cabeza} boton={textoBoton(sf, salesOpen)} title="Preguntas frecuentes" strong={sf.facts.eventName} />}
    >
      <section className={base.block} aria-labelledby="ayuda-h">
        <div className={base.shell}>
          <h2 id="ayuda-h" className={base.h2}>
            ¿Qué necesitas?
          </h2>
          <Tarjetas
            items={HELP.map((h) => ({
              ...h,
              href: h.href === '/como-llegar' ? withPreview(h.href, preview) : h.href,
              shot: alcanza ? fotos.otra() : null,
            }))}
          />
        </div>
      </section>
      {group('evento', 'Sobre el evento', 'Lo que más nos preguntan de este evento.', eventFaq, base.toneSoft, fotoEvento)}
      {group(
        'compra',
        'Sobre tu compra',
        'Boletos, código QR y transferencias.',
        BUY_FAQ,
        eventFaq.length ? base.toneBase : base.toneSoft,
        fotoCompra,
        true,
      )}
      <section className={`${base.block} ${eventFaq.length ? base.toneSoft : base.toneBase}`} aria-labelledby="segura-h">
        <div className={base.shell}>
          <h2 id="segura-h" className={base.h2}>
            Compra segura
          </h2>
          <div className={fotoSegura ? styles.faqFoto : styles.segura}>
            {fotoSegura ? <Foto shot={fotoSegura} className={styles.dayArt} sizes={SIZES.full} /> : null}
            <ul className={styles.rules}>
              <li>
                <span className={base.factIcon} aria-hidden="true">
                  <AutoIcon3D name="shield" />
                </span>
                <span>{a?.notice || 'Compra solo en este sitio o en taquillas autorizadas. Cada código QR entra una sola vez.'}</span>
              </li>
              <li>
                <span className={base.factIcon} aria-hidden="true">
                  <AutoIcon3D name="ticket" />
                </span>
                <span>Tu boleto llega a tu correo en cuanto se confirma el pago y queda guardado en tu cuenta.</span>
              </li>
            </ul>
          </div>
          <p className={styles.legal}>
            <Link href="/terminos">Términos</Link>
            <span aria-hidden="true">·</span>
            <Link href="/privacidad">Privacidad</Link>
            <span aria-hidden="true">·</span>
            <Link href="/cuenta">Mi cuenta</Link>
          </p>
        </div>
      </section>
      <PageCta sf={sf} salesOpen={salesOpen} photo={cierre} next={{ href: withPreview('/evento', preview), label: 'Ver el evento' }} />
    </Frame>
  );
}
