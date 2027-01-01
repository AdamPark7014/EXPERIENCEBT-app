import type { VentaDeEvento } from '@/lib/sales';
import { Faltan } from '@/components/AperturaVenta';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import {
  atraccionesSinRepetir,
  eventDays,
  perksForOffer,
  repartirHistoria,
  repartirPreguntas,
  repartirReglas,
  saleZonesSinMapa,
  yaDicho,
  type AutoScene,
  type PageImageRef,
  type SaleZoneOffer,
  type StorefrontPage,
  type ZonaDelMapa,
} from '@boletera/shared';
import { cuantasFechas, type Abono } from '@/lib/abonos';
import { formatPrice } from '@/lib/event-config';
import { moneyExact } from '@/lib/format';
import type { EventListItem } from '@/lib/storefront-types';
import { scheduleLabel, showtimesLabel, type PublicStorefront } from '@/lib/tenant-page';
import { aLas, aTodoLoAncho, ajusta, detallesDeZona, diaLargo, esDeNoche, esFoto, horaDeInicio, renglones, preguntasDeDatos, textoDelEvento } from './arte';
import { AutoRoot, autoScene, autoWordmark } from './AutoRoot';
import { bancoAncho, bancoDePortada, esCartel, esDelBanco, foto, SIZES, type Shot } from './photo';
import { SeatMapSection } from './SeatMapSection';
import s from './Portada.module.scss';

/**
 * Portada de un evento armado desde el panel, con el diseño que Adam aprobó el 25-12-2026: letra enorme, fotos en su color
 * real, bloques de color a todo lo ancho y moldes que cambian de una sección a otra. Hay varias composiciones y el código
 * escoge según el tipo de evento y sus fotos; la ficha de la IA solo trae textos. Precios, fechas y sede salen de la base.
 */
export type Forma = 'cartel' | 'escenario';
export const FORMA: Record<AutoScene, Forma> = {
  circo: 'cartel',
  feria: 'cartel',
  fiesta: 'cartel',
  sabor: 'cartel',
  deporte: 'cartel',
  charla: 'cartel',
  concierto: 'escenario',
  teatro: 'escenario',
  gala: 'escenario',
};

/** Lo que la portada lee del evento: `GET /discovery/events/:slug?lite=1`, sin el mapa de asientos. */
export type EventoDePortada = {
  id?: string;
  saleMode?: string;
  saleZones?: ZonaDelMapa[];
  offers?: SaleZoneOffer[] | null;
  sale?: VentaDeEvento | null;
};

type Texto = { name: string; text: string };
/** Un momento de la página: título, textos y, si hay, su foto. El molde lo decide `moldes`. */
type Momento = { id: string; tipo: 'lista' | 'dato' | 'frase'; title: string; lead: string; items: Texto[]; foto: Shot | null; ancho: boolean; mapa?: string; remate?: { id: string; title: string; items: Texto[] } };
type Molde = 'plena' | 'banda' | 'bloque' | 'collage' | 'renglones' | 'frase';

const SEDE = /llegando|caminando|carpas|vest[ií]bulo|puestos|aire libre|butacas y palcos|recinto|gimnasio/i;
const MES = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'long' });
const SEMANA = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long' });
const mayus = (t: string) => t.charAt(0).toLocaleUpperCase('es-MX') + t.slice(1);
/** Quita el punto final, menos el de «p. m.». */
const sinPunto = (t: string) => t.replace(/(?<![ap]\.\s?m)\.$/, '');
const conPunto = (t: string) => (t.endsWith('.') ? t : `${t}.`);
/** «1 al 3 de octubre»; si cambia de mes, «30 de abril al 2 de mayo». */
function rango(facts: PublicStorefront['facts']): string {
  const dias = eventDays(facts.startsAt, facts.endsAt).map((d) => new Date(`${d}T12:00:00Z`));
  if (dias.length < 2) return '';
  const [a, b] = [dias[0], dias[dias.length - 1]];
  const [ma, mb] = [MES.format(a), MES.format(b)];
  return `${a.getUTCDate()}${ma === mb ? '' : ` de ${ma}`} ${dias.length === 2 ? 'y' : 'al'} ${b.getUTCDate()} de ${mb}`;
}
/** Sin renglones que otro ya dice completo. */
const sinEco = (textos: string[]) => textos.filter((t, i) => !textos.some((o, k) => k !== i && o.length > t.length && o.toLocaleLowerCase('es-MX').includes(sinPunto(t).toLocaleLowerCase('es-MX'))));

export function Portada({
  sf,
  page: guardada,
  salesOpen,
  seatEvent = null,
  preview = null,
  otros = [],
  abonos = [],
}: {
  sf: PublicStorefront;
  page: StorefrontPage;
  salesOpen: boolean;
  /** Si vende por mapa, sale el recinto en 3D. */
  seatEvent?: EventoDePortada | null;
  /** Liga de vista previa del borrador: el menú la conserva al cambiar de ruta. */
  preview?: string | null;
  /** Los demás eventos que vende el mismo cliente, cada uno con su próxima fecha. */
  otros?: readonly EventListItem[];
  abonos?: readonly Abono[];
}) {
  const { facts } = sf;
  const offers = facts.offers.filter((o) => o.available);
  // Solo lo que usa la sección: esto viaja dentro de la página.
  const delMapa = seatEvent?.saleMode === 'map' ? (seatEvent.saleZones ?? []) : [];
  const susBoletos = (seatEvent?.offers ?? []).map(({ id, zone, name, basePrice, remainingQuantity, isAvailable }) => ({ id, zone, name, basePrice, remainingQuantity, isAvailable }));
  const enVenta = saleZonesSinMapa(delMapa, susBoletos);
  const hasMap = enVenta.length > 0;
  const zonas = enVenta.filter((z) => !z.soldOut);
  const precios = zonas.length ? zonas.map((z) => z.price) : offers.map((o) => o.price);
  const desde = precios.length ? Math.min(...precios) : null;
  const varios = new Set(precios).size > 1;
  const abierta = salesOpen && desde != null;
  // Antes de abrir la venta el botón baja a los precios: /boletos todavía no tiene nada que comprar.
  const pronto = !abierta && Boolean(sf.pronto) && !hasMap;
  const comprar = abierta ? 'Comprar boletos' : pronto ? 'Ver precios' : 'Ver boletos';
  const idBoletos = seccion(guardada, 'tickets')?.id ?? 'boletos';
  const irA = pronto ? `#${idBoletos}` : '/boletos';

  const page = sinRepetir(guardada, sf, hasMap);
  const scene = autoScene(sf, page);
  const forma = FORMA[scene];
  const par = page.theme.fontPair;
  const liga = (ruta: string) => (preview ? `${ruta}?preview=${encodeURIComponent(preview)}` : ruta);
  const place = facts.venue ? [facts.venue.name, facts.venue.city].filter(Boolean).join(', ') : '';
  const dia = diaLargo(facts);
  const varias = dia ? '' : rango(facts);
  const [diaCorto, anio] = varias ? [varias, facts.startsAt!.slice(0, 4)] : dia ? [dia.replace(/ de \d{4}$/, ''), dia.match(/\d{4}$/)?.[0] ?? ''] : [scheduleLabel(facts.startsAt, facts.endsAt), ''];
  const horas = facts.showtimes ?? [];
  const inicio = horaDeInicio(facts);

  // ------------------------------------------------------------ fotos: primero las del cliente, cada una una sola vez
  const img = (ref: PageImageRef | null | undefined): Shot | null => (ref && sf.assets[ref.asset] ? { src: sf.assets[ref.asset], alt: ref.alt } : null);
  const portada = img(page.hero.image);
  const afiche = portada && ((page.hero.image!.asset === 'cover' ? !esFoto(portada.src) : esCartel(portada.src)) || !aTodoLoAncho(portada.src)) ? portada : null;
  const usadas = new Set([page.hero.image, ...page.sections.map((x) => ('image' in x ? x.image : null))].map((r) => r?.asset));
  const libres = Object.keys(sf.assets)
    .filter((k) => k.startsWith('photo:') && !usadas.has(k) && !esCartel(sf.assets[k]))
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)))
    .map((k) => ({ src: sf.assets[k], alt: `${facts.eventName}, foto del evento` }));
  const sinFotos = !Object.keys(sf.assets).length;
  const banco = bancoDePortada(scene, textoDelEvento(sf, page), sinFotos);
  const tomar = (test: (x: Shot) => boolean = () => true): Shot | null => {
    const k = banco.findIndex(test);
    return k === -1 ? null : banco.splice(k, 1)[0];
  };
  const fondo = afiche ? null : (portada ?? tomar((x) => bancoAncho(x.src)));
  const deSede = img(seccion(page, 'arrive')?.image) ?? libres.splice(libres.length > 1 ? 1 : 0, libres.length > 1 ? 1 : 0)[0] ?? tomar((x) => SEDE.test(x.alt)) ?? null;
  const suyaHistoria = libres.shift() ?? null;

  // ------------------------------------------------------------ momentos y su molde
  const momentos = armarMomentos(page, img);
  // Una frase sin foto propia abre el collage, si el banco tiene con qué hablar de este evento.
  const collage = momentos.find((m) => m.tipo === 'frase' && !m.foto);
  // Las fotos del cliente que nadie más usa salen todas (hasta seis): con tres o más, el collage va primero.
  const faltan = momentos.filter((m) => !m.foto && m !== collage).length;
  const propias = Math.min(6, Math.max(libres.length - faltan, libres.length >= 3 ? 3 : 0));
  const fotosCollage = propias > 0 ? libres.splice(0, propias) : collage && banco.length >= (sinFotos ? 5 : 3) ? ordenarCollage(banco, banco.length > 4 + faltan ? 4 : 3).map((f) => tomar((x) => x === f)!) : [];
  // Una a tres del cliente se completan hasta cuatro con el banco: una sola no enseña cómo se vive el evento.
  if (propias > 0 && propias < 4 && banco.length + propias >= 4 + faltan) fotosCollage.push(...banco.splice(0, 4 - propias));
  for (const m of momentos) if (!m.foto && m !== collage) m.foto = libres.shift() ?? tomar((x) => bancoAncho(x.src));
  if (forma === 'escenario') {
    // Un concierto abre con la foto más grande, no con la lista.
    const k = momentos.findIndex((m) => m.foto && m.ancho && m.tipo === 'dato');
    if (k > 0) momentos.unshift(...momentos.splice(k, 1));
  }
  // Si al banco le sobra una foto después de repartir, «De qué se trata» no se queda en puro texto.
  const deHistoria = suyaHistoria ?? tomar((x) => bancoAncho(x.src));
  const conMolde = moldes(momentos, forma, fotosCollage.length ? collage : undefined, Boolean(deHistoria));

  // ------------------------------------------------------------ textos
  // La fecha y la sede ya están arriba: un párrafo que solo las repite se queda en «El evento».
  const contada = repartirHistoria(page, true).portada;
  const historia = contada.filter((p, i) => i === 0 || !(/\bde 20\d\d\b/.test(p) && facts.venue?.name && p.includes(facts.venue.name)));
  const presenta = facts.orgName && facts.orgName.trim().toLocaleLowerCase('es-MX') !== facts.eventName.trim().toLocaleLowerCase('es-MX') ? facts.orgName : '';
  const publico = page.info?.audience?.trim() ?? '';
  const datos = [
    publico ? { dt: 'Para quién', dd: publico } : null,
    presenta ? { dt: 'Presenta', dd: presenta } : null,
  ].filter((x): x is { dt: string; dd: string } => Boolean(x));
  const llegada = seccion(page, 'arrive');
  const suyas = llegada?.faq ?? [];
  const preguntas = [...suyas, ...preguntasDeDatos(sf, [...suyas, ...(page.info?.faq ?? [])]).slice(0, Math.max(0, 6 - suyas.length))];
  const avisos = [llegada?.notice ?? '', ...repartirReglas(page.info?.rules ?? [], llegada?.notice).portada].filter(Boolean);

  const bloques: ReactNode[] = [];
  // La compra va primero: antes quedaba a media página, después de tres secciones.
  const boletos = seccion(page, 'tickets');
  bloques.push(
    hasMap ? (
      <div key="mapa" className={s.recinto}>
        <SeatMapSection
          zonas={delMapa}
          offers={susBoletos}
          rutaMapa={`/discovery/events/${encodeURIComponent(facts.eventSlug ?? '')}${sf.preview && preview ? `?preview=${encodeURIComponent(preview)}` : ''}`}
          title={boletos?.title && /zona|lugar/i.test(boletos.title) ? sinViuda(boletos.title) : sinViuda('Elige tu zona')}
          intro="Toca una zona y mira cómo se ve el escenario desde ahí antes de comprar."
          accent={sf.papeles?.bloque ?? sf.brand.primary}
          sign={autoWordmark(sf)}
          poster={foto((afiche ?? fondo)?.src ?? '').src}
          basePath="/boletos"
          detalles={detallesDeZona(page)}
        />
        <Pasos />
      </div>
    ) : (
      <Boletos key="boletos" t={boletos} sf={sf} salesOpen={salesOpen} forma={forma} />
    ),
  );
  const cinta = seccion(page, 'marquee');
  if (cinta) bloques.push(<p key={cinta.id} className={s.cinta}>{cinta.words.map((w) => <span key={w}>{w}</span>)}</p>);
  bloques.push(<Historia key="historia" parrafos={historia} datos={datos} shot={deHistoria} href={liga('/evento')} />);
  const cifras = seccion(page, 'stats');
  if (cifras) {
    bloques.push(
      <section key={cifras.id} id={cifras.id} className={s.cifras} aria-label={cifras.note || 'Cifras'}>
        <ul>{cifras.items.map((it) => <li key={it.label}><strong>{it.value}</strong>{it.label}</li>)}</ul>
        {cifras.note ? <p>{cifras.note}</p> : null}
      </section>,
    );
  }
  const elenco = seccion(page, 'lineup');
  if (elenco) bloques.push(<Elenco key={elenco.id} e={elenco} />);
  const [primero, ...resto] = conMolde;
  if (primero) bloques.push(<Bloque key={primero.m.id} {...primero} collage={fotosCollage} />);
  const programa = seccion(page, 'schedule');
  if (programa) bloques.push(<Fechas key={programa.id} p={programa} sf={sf} />);
  // Entre la lista de lo que se vive y la de boletos va una foto: en teléfono salían tres listas seguidas.
  if (resto[0]?.m.foto) {
    const puente = resto.shift()!;
    bloques.push(<Bloque key={puente.m.id} {...puente} collage={fotosCollage} />);
  }
  for (const x of resto) bloques.push(<Bloque key={x.m.id} {...x} collage={fotosCollage} />);
  const galeria = !collage && fotosCollage.length ? <Collage key="fotos" title={seccion(page, 'gallery')?.title ?? 'Así se vive'} lead={seccion(page, 'gallery')?.lead ?? ''} fotos={fotosCollage} /> : null;
  // El horario queda entre dos fotos: la galería va antes si nada más lo separa de los boletos, y después si ya hay una.
  if (!resto.length) bloques.push(galeria);
  bloques.push(<Recorrido key="recorrido" sf={sf} page={page} />);
  if (resto.length) bloques.push(galeria);
  bloques.push(<Llegar key="llegar" a={llegada} sf={sf} shot={deSede} href={liga('/como-llegar')} />);
  bloques.push(
    <section key="dudas" id="dudas" className={s.dudas} aria-labelledby="dudas-h">
      <Titulo id="dudas-h">Antes de comprar</Titulo>
      <div>
        {preguntas.map((f, i) => (
          <details key={f.q} open={i === 0}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
        {avisos.length ? (
          <details>
            <summary>Avisos importantes</summary>
            <ul>{avisos.map((r) => <li key={r}>{r}</li>)}</ul>
          </details>
        ) : null}
        <Link href={liga('/preguntas')} className={s.liga}>Más preguntas</Link>
      </div>
    </section>,
  );
  if (abonos.length) bloques.push(<Abonos key="abonos" abonos={abonos} />);
  if (otros.length) bloques.push(<Otros key="otros" eventos={otros} />);
  const final = seccion(page, 'final');
  bloques.push(
    <section key="final" id={final?.id ?? 'final'} className={s.final} data-cta-cierre="" aria-labelledby="final-h">
      <div>
        <div>
          <h2 id="final-h">{sinViuda(final?.title ?? facts.eventName)}</h2>
          <p>{conPunto([dia || [diaCorto, anio].filter(Boolean).join(' de '), horas.length ? showtimesLabel(horas) : dia ? inicio : ''].filter(Boolean).join(', '))} {place}</p>
        </div>
        <Link href={irA} className={s.boton}>{comprar}</Link>
      </div>
    </section>,
  );

  // ------------------------------------------------------------ cabecera
  const lineas = tituloEnDos(page, facts.eventName, forma);
  const pase = (
    <Pase
      diaCorto={diaCorto}
      detalle={[anio, place].filter(Boolean).join(', ')}
      horas={horas}
      inicio={inicio}
      variosDias={!diaLargo(facts)}
      desde={desde}
      varios={varios}
      href={hasMap ? '#mapa' : irA}
      aviso={pronto ? 'Muy pronto a la venta' : !abierta && sf.abre ? <><b>A la venta el {sf.abre}</b>{sf.cambio ? <Faltan cambio={sf.cambio} /> : null}</> : null}
      etiqueta={hasMap ? 'Elegir lugar' : comprar}
    />
  );
  return (
    <AutoRoot sf={sf} page={page} salesOpen={salesOpen} active="inicio" preview={preview} extraNav={hasMap ? [{ href: '#mapa', label: 'Lugares' }] : []} sobreArte={forma === 'escenario' && Boolean(fondo)} ctaEnPortada abreMapa={hasMap} desde={desde}>
      <div className={s.portada} data-forma={forma} data-escena={scene} data-fuente={par} data-luz={page.theme.surface}>
        {forma === 'escenario' && fondo ? (
          <section aria-label="Portada" data-arte="">
            <div className={s.escenario}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...foto(fondo.src)} sizes={SIZES.cover} alt={fondo.alt} width={1920} height={1280} fetchPriority="high" decoding="async" />
              <Ilustrativa shot={fondo} />
              <h1 style={medida(lineas.grande, par, { ancho: 80, max: 11, alto: 24 }, { ancho: 88, max: 23, alto: 64 })}>
                <span>{lineas.grande} </span>
                {lineas.chico ? <small>{lineas.chico}</small> : null}
              </h1>
            </div>
            {pase}
          </section>
        ) : (
          <section aria-label="Portada" className={s.cartel} data-afiche={afiche ? '' : undefined}>
            {fondo ? (
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...foto(fondo.src)} sizes={SIZES.cabecera} alt={fondo.alt} width={1920} height={1280} fetchPriority="high" decoding="async" />
                <Ilustrativa shot={fondo} />
              </figure>
            ) : null}
            <div>
              <h1 style={medida(lineas.grande, par, { ancho: 40, max: 5.8, alto: 24 }, { ancho: 88, max: 11.5, alto: 44 })}>
                <ConPareja>{lineas.grande}</ConPareja>
                {lineas.chico ? <small> {lineas.chico}</small> : null}
              </h1>
              {page.hero.intro ? <p className={s.intro}>{page.hero.intro}</p> : null}
              {afiche ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className={s.afiche} src={foto(afiche.src).src} srcSet={foto(afiche.src).srcSet} sizes={SIZES.tile} alt={afiche.alt} fetchPriority="high" decoding="async" />
              ) : null}
              {pase}
            </div>
          </section>
        )}
        <main>{bloques}</main>
      </div>
    </AutoRoot>
  );
}

// ---------------------------------------------------------------- lo que decide el código

export function seccion<T extends StorefrontPage['sections'][number]['type']>(page: StorefrontPage, type: T) {
  return page.sections.find((x) => x.type === type) as Extract<StorefrontPage['sections'][number], { type: T }> | undefined;
}

/** Las preguntas se reparten con «Preguntas», y lo que boletos y llegada ya dicen no se repite en las atracciones. */
function sinRepetir(guardada: StorefrontPage, sf: PublicStorefront, hasMap: boolean): StorefrontPage {
  const sections = guardada.sections.map((x) => (x.type === 'arrive' ? { ...x, faq: repartirPreguntas(x.faq, guardada.info?.faq ?? []).portada } : x));
  const dichos = [
    ...(hasMap ? [] : sf.facts.offers.filter((o) => o.available).map((o) => `${o.name}: ${o.description ?? ''}`)),
    ...sections.flatMap((x) =>
      x.type === 'tickets' ? x.perks.filter((p) => !hasMap || p.includes(':')) : x.type === 'arrive' ? [...x.faq.map((f) => `${f.q} ${f.a}`), x.notice, x.hours, x.transport] : [],
    ),
  ];
  return { ...guardada, sections: sections.map((x) => (x.type === 'highlights' ? { ...x, items: atraccionesSinRepetir(x.items, dichos, -1) } : x)) };
}

/** Funciones, QR y tipos de boleto ya se leyeron arriba, junto a la compra: aquí solo queda lo que se vive. */
function soloDelShow<T extends { name: string }>(items: readonly T[]): readonly T[] {
  const quedan = items.filter((i) => !/\bqr\b|\bfunciones\b|^boletos?\b/i.test(i.name));
  return quedan.length ? quedan : items;
}

function armarMomentos(page: StorefrontPage, img: (r: PageImageRef | null) => Shot | null): Momento[] {
  const out: Momento[] = [];
  for (const x of page.sections) {
    if (x.type === 'highlights') out.push({ id: x.id, tipo: 'lista', title: x.title, lead: x.lead, items: soloDelShow(x.items).map((i) => ({ name: i.name, text: i.blurb })), foto: img(x.image), ancho: true });
    if (x.type === 'feature') out.push({ id: x.id, tipo: 'dato', title: x.title, lead: '', items: x.facts.filter((f) => f.text !== x.title).map((f) => ({ name: '', text: f.text })), foto: img(x.image), ancho: x.variant === 'b' });
    if (x.type === 'band') out.push({ id: x.id, tipo: 'frase', title: x.title, lead: x.lead, items: [], foto: img(x.image), ancho: true });
  }
  // La lista sin foto se ve con la del destacado que sigue: juntas cuentan una sola cosa y ese destacado queda de remate.
  const lista = out.find((m) => m.tipo === 'lista' && !m.foto);
  const suyo = lista && out.find((m) => m.tipo === 'dato' && m.foto);
  if (lista && suyo) {
    lista.foto = suyo.foto;
    lista.remate = { id: suyo.id, title: suyo.title, items: suyo.items };
    out.splice(out.indexOf(suyo), 1);
  }
  return out;
}

/** Un molde por momento, sin repetir el de la sección anterior. */
function moldes(momentos: Momento[], forma: Forma, collage?: Momento, fotoAntes = false): { m: Momento; molde: Molde; lado: boolean }[] {
  let antes: Molde | null = null;
  // La foto de «De qué se trata» va a la derecha: la que sigue, a la izquierda.
  let lado = fotoAntes;
  return momentos.map((m) => {
    const orden: Molde[] =
      m === collage
        ? ['collage']
        : m.foto && !aTodoLoAncho(m.foto.src)
          ? // Una foto chica o con la cara muy cerca va a un lado del texto: a todo lo ancho salía borrosa y gigante.
            ['bloque']
        : !m.foto
          ? [m.tipo === 'lista' ? 'renglones' : 'frase']
          : m.tipo === 'lista'
            ? forma === 'cartel' ? ['plena', 'bloque'] : ['bloque', 'plena']
            : ['banda', 'bloque'];
    const molde: Molde = orden.find((x) => x !== antes) ?? orden[0];
    antes = molde;
    if (molde === 'bloque') lado = !lado;
    return { m, molde, lado };
  });
}

/** Collage: la primera con gente o cosas de cerca, luego dos o tres del espectáculo. */
function ordenarCollage(banco: readonly Shot[], cuantas: number): Shot[] {
  const gente = banco.find((x) => /familia|amigos|gente|m[uú]sico|ponente/i.test(x.alt)) ?? banco[0];
  return [gente, ...banco.filter((x) => x !== gente)].slice(0, cuantas);
}

/**
 * Qué parte del título va enorme. En «cartel», todo. En «escenario», el nombre del evento; lo demás va chico debajo, salvo
 * que el título completo ya sea corto.
 */
function tituloEnDos(page: StorefrontPage, nombre: string, forma: Forma): { grande: string; chico: string } {
  const partes = renglones(page.hero.titleLight, page.hero.titleBold);
  const todo = partes.join(' ');
  if (forma === 'cartel' || partes.length < 2 || todo.length <= 18) return { grande: todo, chico: '' };
  const [a, b] = partes;
  const en = (t: string) => nombre.toLocaleLowerCase('es-MX').startsWith(t.toLocaleLowerCase('es-MX'));
  const cola = /^(?:de|del|al|en|a|con|y)\s/i.test(b);
  return en(a) || cola || a.length >= b.length ? { grande: a, chico: b } : { grande: todo, chico: '' };
}

type Caja = { ancho: number; max: number; alto: number };
export const medida = (texto: string, par: StorefrontPage['theme']['fontPair'], compu: Caja, telefono: Caja) => ({ '--t': ajusta(texto, par, compu), '--tm': ajusta(texto, par, telefono) }) as CSSProperties;

const fechaCorta = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${SEMANA.format(d)} ${d.getUTCDate()} de ${MES.format(d)}`;
};

// ---------------------------------------------------------------- piezas

export const Ilustrativa = ({ shot }: { shot: Shot }) => (esDelBanco(shot.src) || /ilustrativa/i.test(shot.alt) ? <span className={s.ilustrativa}>Imagen ilustrativa</span> : null);

export function Foto({ shot, className }: { shot: Shot; className?: string }) {
  return (
    <figure className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...foto(shot.src)} sizes={SIZES.full} alt={shot.alt} width={1920} height={1280} loading="lazy" decoding="async" />
      <Ilustrativa shot={shot} />
    </figure>
  );
}

/** Las dos últimas palabras bajan juntas: ningún título deja una palabra corta sola en el último renglón. */
const sinViuda = (t: string) => (t.split(' ').length > 2 ? t.replace(/ (\S{1,8}) (\S{1,8})$/, ' $1\u00a0$2') : t);

/** Título de página: las dos últimas palabras van juntas si caben en el renglón («Payasos Chispitas»); si no, se parten. */
export function ConPareja({ children: t }: { children: string }) {
  const m = t.match(/^(.+ )(\S+ \S{4,14})$/);
  return m ? <>{m[1]}<span className={s.pareja}>{m[2]}</span></> : t;
}

/** «la explanada», «el escenario»: en pantallas anchas el artículo baja con su palabra; en teléfono no cabrían juntas. */
function conArticulo(t: string): ReactNode {
  const m = t.match(/^(.+ )((?:el|la|los|las|un|una|tu|su) \S{9,13})$/i);
  return m ? <>{m[1]}<span className={s.junto}>{m[2]}</span></> : sinViuda(t);
}

/** Título de sección: enorme si es corto, un poco menos si es una frase. */
export function Titulo({ id, children }: { id: string; children: string }) {
  const n = children.length;
  return (
    <h2 id={id} data-largo={n > 34 ? 'frase' : n > 22 ? 'medio' : undefined} data-palabra={children.split(' ').some((p) => p.length > 11) ? 'larga' : undefined}>
      {conArticulo(children)}
    </h2>
  );
}

function Pase({ diaCorto, detalle, horas, inicio, variosDias, desde, varios, href, aviso, etiqueta }: { diaCorto: string; detalle: string; horas: string[]; inicio: string; variosDias: boolean; desde: number | null; varios: boolean; href: string; aviso: ReactNode; etiqueta: string }) {
  return (
    <div className={s.pase}>
      <p className={s.cuando}>
        <strong>{diaCorto}</strong> <span>{detalle}</span>
        {aviso ? <em>{aviso}</em> : null}
      </p>
      {horas.length > 1 ? (
        <ul className={s.funciones} aria-label="Funciones">
          {horas.map((h) => (
            <li key={h}>
              <Link href={href}>{showtimesLabel([h])}</Link>
            </li>
          ))}
        </ul>
      ) : inicio ? (
        <p className={s.hora}>{variosDias ? 'Primer día' : 'Empieza'} {aLas(inicio)}</p>
      ) : null}
      {desde != null ? (
        <p className={s.precio}>
          <span>{varios ? 'Desde' : 'Boleto'}</span> <strong>{formatPrice(desde)}</strong>
        </p>
      ) : null}
      <Link href={href} className={s.boton} data-cta-cabecera="">
        {etiqueta}
      </Link>
    </div>
  );
}

function Historia({ parrafos, datos, shot, href }: { parrafos: string[]; datos: { dt: string; dd: string }[]; shot: Shot | null; href: string }) {
  if (!parrafos.length) return null;
  const [entrada, ...mas] = parrafos;
  return (
    <section id="de-que-se-trata" className={s.historia} data-foto={shot ? '' : undefined} aria-label="De qué se trata">
      <div>
        <p className={s.entrada}>{entrada}</p>
        {mas.map((p) => <p key={p}>{p}</p>)}
        {datos.length ? (
          <dl>
            {datos.map((d) => (
              <div key={d.dt}>
                <dt>{d.dt}</dt>
                <dd>{d.dd}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <Link href={href} className={s.liga}>Conoce el evento</Link>
      </div>
      {shot ? <Foto shot={shot} /> : null}
    </section>
  );
}

/** Quiénes se presentan: los dos primeros, los más grandes. */
export function Elenco({ e }: { e: Extract<StorefrontPage['sections'][number], { type: 'lineup' }> }) {
  return (
    <section id={e.id} className={s.elenco} aria-labelledby={`${e.id}-h`}>
      <Titulo id={`${e.id}-h`}>{e.title}</Titulo>
      {e.note ? <p className={s.apoyo}>{e.note}</p> : null}
      <ul>
        {e.entries.map((x, i) => (
          <li key={`${x.date}-${x.label}`} data-estelar={i < 2 ? '' : undefined}>
            {x.label}
            {x.date ? <small>{fechaCorta(x.date)}</small> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Bloque({ m, molde, lado, collage }: { m: Momento; molde: Molde; lado: boolean; collage: Shot[] }) {
  const id = `${m.id}-h`;
  const textos = m.items.length ? (
    <ul className={s.textos} data-count={m.items.length}>
      {m.items.map((it) => (
        <li key={it.name || it.text}>
          {it.name ? <h3>{it.name}</h3> : null}
          {it.text ? <p>{it.text}</p> : null}
        </li>
      ))}
    </ul>
  ) : null;
  const lead = m.lead ? <p className={s.apoyo}>{m.lead}</p> : null;
  if (molde === 'collage') return <Collage id={m.id} title={m.title} lead={m.lead} fotos={collage} />;
  if (molde === 'plena') {
    return (
      <section id={m.id} className={s.plena} aria-labelledby={id}>
        <header>
          <Titulo id={id}>{m.title}</Titulo>
          {lead}
        </header>
        <Foto shot={m.foto!} />
        {textos}
        {m.remate ? (
          <p id={m.remate.id} className={s.remate}>
            <strong>{m.remate.title}</strong> {m.remate.items.map((i) => conPunto(i.text)).join(' ')}
          </p>
        ) : null}
      </section>
    );
  }
  return (
    <section id={m.id} className={s[molde]} data-lado={lado ? '' : undefined} data-chica={m.foto && !aTodoLoAncho(m.foto.src) ? '' : undefined} aria-labelledby={id}>
      {m.foto ? <Foto shot={m.foto} /> : null}
      <div>
        <Titulo id={id}>{m.title}</Titulo>
        {lead}
        {textos}
        {m.mapa ? <a className={s.boton} data-mapa="" href={m.mapa} target="_blank" rel="noreferrer noopener">Abrir en el mapa</a> : null}
      </div>
    </section>
  );
}

/** Liga al mapa de la sede: la del panel o, si no hay, una búsqueda con su nombre y dirección. */
export function mapaDe(v: PublicStorefront['facts']['venue']): string {
  const busca = v?.name && !/por anunciar/i.test(v.name) ? [v.name, v.address, v.city, v.state].filter(Boolean).join(', ') : '';
  return v?.mapsUrl || (busca ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(busca)}` : '');
}

export function Collage({ id = 'fotos', title, lead, fotos }: { id?: string; title: string; lead: string; fotos: Shot[] }) {
  // Una sola foto lleva el título encima: en su propia franja quedaba un bloque de color casi vacío.
  if (fotos.length === 1 && aTodoLoAncho(fotos[0].src)) {
    return <Bloque m={{ id, tipo: 'dato', title, lead, items: [], foto: fotos[0], ancho: true }} molde="banda" lado={false} collage={[]} />;
  }
  const deMuestra = fotos.filter((f) => esDelBanco(f.src) || /ilustrativa/i.test(f.alt)).length;
  return (
    <section id={id} className={s.collage} data-fotos={fotos.length} aria-labelledby={`${id}-h`}>
      {fotos.map((f) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={f.src} {...foto(f.src)} sizes={SIZES.full} alt={f.alt} width={1600} height={1067} loading="lazy" decoding="async" />
      ))}
      <div>
        <Titulo id={`${id}-h`}>{title}</Titulo>
        {lead ? <p>{lead}</p> : null}
        {deMuestra ? <p className={s.aviso}>{deMuestra === fotos.length ? 'Imágenes ilustrativas' : 'Algunas imágenes son ilustrativas'}</p> : null}
      </div>
    </section>
  );
}

/** Días y funciones con su nombre; en un evento largo, solo los días que tienen algo que decir y el rango. */
export function Fechas({ p, sf }: { p: Extract<StorefrontPage['sections'][number], { type: 'schedule' }>; sf: PublicStorefront }) {
  const days = eventDays(sf.facts.startsAt, sf.facts.endsAt);
  const rotulo = new Map(p.entries.map((e) => [e.date, e.label]));
  const filas = days.length === 1 && p.entries.length > 1 ? p.entries.map((e) => ({ iso: days[0], label: e.label })) : days.map((iso) => ({ iso, label: rotulo.get(iso) ?? '' }));
  const visibles = filas.length > 7 && filas.some((f) => f.label) ? filas.filter((f) => f.label) : filas;
  if (!visibles.length) return null;
  return (
    <section id={p.id} className={s.fechas} aria-labelledby={`${p.id}-h`}>
      <header>
        <Titulo id={`${p.id}-h`}>{p.title}</Titulo>
        {p.note ? <p className={s.apoyo}>{p.note}</p> : null}
      </header>
      <ol data-muchas={visibles.length > 7 ? '' : undefined}>
        {visibles.map(({ iso, label }) => {
          const d = new Date(`${iso}T12:00:00Z`);
          return (
            <li key={`${iso}-${label}`}>
              <Link href="/boletos">
                <strong>{d.getUTCDate()}</strong>{' '}
                <span>
                  {mayus(SEMANA.format(d))} <small>de {MES.format(d)}</small>{' '}
                </span>
                {label ? <b>{label}</b> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function Boletos({ t, sf, salesOpen, forma }: { t?: Extract<StorefrontPage['sections'][number], { type: 'tickets' }>; sf: PublicStorefront; salesOpen: boolean; forma: Forma }) {
  const offers = sf.facts.offers.filter((o) => o.available).slice(0, 8);
  const nombres = offers.map((o) => o.name);
  const listas = offers.map((o) => perksForOffer(t?.perks ?? [], o.name, nombres));
  const deTodos = offers.length > 1 ? listas[0].filter((p) => listas.every((l) => l.includes(p))) : [];
  const horas = sf.facts.showtimes ?? [];
  const id = t?.id ?? 'boletos';
  // Lo que traen todos los boletos se dice una vez arriba, no en cada uno.
  const lineasDe = (o: (typeof offers)[number], i: number, nota: string) => sinEco([nota, o.description ?? '', ...listas[i].filter((p) => !(o.description && yaDicho(p, [o.description])) && !deTodos.includes(p))].filter(Boolean));
  const notaDe = (o: (typeof offers)[number]) => {
    const m = o.name.match(/\(([^)]+)\)$/);
    return m && /\d/.test(m[1]) ? mayus(m[1]) : '';
  };
  const accion = salesOpen ? 'Comprar' : 'Ver boletos';
  const enComun = deTodos.filter((p) => horas.length < 2 || !/funci[oó]n/i.test(p)).map((p) => conPunto(mayus(p))).join(' ');
  return (
    <section id={id} className={s.boletos} data-clase={forma === 'cartel' ? 'talon' : 'zona'} aria-labelledby={`${id}-h`}>
      <header>
        <Titulo id={`${id}-h`}>{t?.title ?? 'Boletos'}</Titulo>
        <p className={s.apoyo}>
          {[horas.length > 1 ? `Sirve para la función que escojas al comprar: ${conPunto(showtimesLabel(horas).replace(/\sy\s/, '\u00a0o\u00a0'))}` : '', enComun].filter(Boolean).join(' ') || 'Precios en pesos mexicanos, por persona.'}
        </p>
      </header>
      {offers.length ? (
        <ul data-count={offers.length}>
          {offers.map((o, i) => {
            const m = o.name.match(/^(.*?)\s*\(([^)]+)\)$/);
            // Lo que va entre paréntesis («2 a 12 años») es un dato del boleto, no parte de su nombre.
            const nombre = m ? m[1] : o.name;
            const nota = notaDe(o);
            return (
              <li key={`${o.zone}-${o.name}`}>
                <div>
                  <h3>
                    {nombre}
                    {m && !nota ? <small> ({m[2]})</small> : null}
                  </h3>
                  {lineasDe(o, i, nota).map((p) => <p key={p}>{sinPunto(p)}</p>)}
                </div>
                <div className={s.tal}>
                  <strong>{formatPrice(o.price)}</strong>
                  {/* Antes de abrir la venta, un botón por boleto solo repetía «Muy pronto». */}
                  {!salesOpen && sf.pronto ? null : (
                    <Link href={`/boletos?zona=${encodeURIComponent(o.zone)}`} className={s.boton} aria-label={`${accion}: ${o.name}`}>
                      {accion}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={s.pronto}>Muy pronto a la venta</p>
      )}
      {t?.upcoming.length ? (
        <ul className={s.luego}>
          {t.upcoming.map((u) => (
            <li key={u.name}>
              <strong>{u.name}</strong> {[u.blurb, u.tag].filter(Boolean).join('. ')}
            </li>
          ))}
        </ul>
      ) : null}
      <Pasos />
    </section>
  );
}

/** Lo que tranquiliza antes de pagar, en un renglón. */
function Pasos() {
  return (
    <ul className={s.pasos} aria-label="Tu compra">
      <li>Pagas en línea, sin filas</li>
      <li>Tus códigos QR llegan por correo</li>
      <li>Entras con tu celular, sin imprimir</li>
    </ul>
  );
}

/** De qué hora a qué hora, en grande, y los momentos del programa. Con varias funciones o días ya lo dice la cabecera. */
function Recorrido({ sf, page }: { sf: PublicStorefront; page: StorefrontPage }) {
  const { facts } = sf;
  const programa = page.info?.program ?? [];
  const inicio = horaDeInicio(facts);
  if (!diaLargo(facts) || (facts.showtimes ?? []).length > 1 || !inicio) return null;
  const fin = facts.endsAt ? showtimesLabel([new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(facts.endsAt))]) : '';
  const noche = esDeNoche(facts);
  if (!fin && !programa.length) return null;
  return (
    <section id="horario" className={s.recorrido} aria-labelledby="horario-h">
      <Titulo id="horario-h">{noche ? 'Así va la noche' : 'Así va el día'}</Titulo>
      <div data-fin={fin ? '' : undefined}>
        <p>
          <strong>{inicio}</strong> Empieza el evento
        </p>
        {fin ? (
          <>
            <span aria-hidden="true" />
            <p>
              <strong>{fin}</strong> {noche ? 'Termina la noche' : 'Termina el evento'}
            </p>
          </>
        ) : null}
      </div>
      {programa.length ? (
        <ol>
          {programa.slice(0, 4).map((p) => (
            <li key={`${p.time}-${p.title}`}>
              <span>{p.time}</span>
              <strong>{p.title}</strong>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function Abonos({ abonos }: { abonos: readonly Abono[] }) {
  return (
    <section id="abonos" className={s.otros} aria-labelledby="abonos-h">
      <Titulo id="abonos-h">{abonos.length > 1 ? 'Abonos' : 'Abono'}</Titulo>
      <ul>
        {abonos.slice(0, 4).map((a) => (
          <li key={a.id}>
            <Link href={`/abonos/${a.slug}`}>
              <h3>{a.name}</h3>
              <p>
                {a.soldOut ? 'Agotado' : moneyExact(a.total, a.currency)}
                <span>{cuantasFechas(a)} en una sola compra</span>
              </p>
              <span className={s.boton}>Ver abono</span>
            </Link>
          </li>
        ))}
      </ul>
      {abonos.length > 4 ? <Link href="/abonos" className={s.liga}>Ver todos los abonos</Link> : null}
    </section>
  );
}

/** Un renglón por evento; con más de cuatro, la lista completa sigue en /boletos. */
function Otros({ eventos }: { eventos: readonly EventListItem[] }) {
  return (
    <section id="otros" className={s.otros} aria-labelledby="otros-h">
      <Titulo id="otros-h">{eventos.length > 1 ? 'Otros eventos' : 'Otro evento'}</Titulo>
      <ul>
        {eventos.slice(0, 4).map((e) => (
          <li key={e.id}>
            <Link href={`/boletos?evento=${encodeURIComponent(e.slug)}`}>
              <h3>{e.title}</h3>
              <p>
                {diaLargo(e) ? [diaLargo(e), horaDeInicio(e)].filter(Boolean).join(', ') : scheduleLabel(e.startsAt, e.endsAt ?? null)}
                {e.venue?.name ? <span>{[e.venue.name, e.venue.city].filter(Boolean).join(', ')}</span> : null}
              </p>
              <span className={s.boton}>Ver boletos</span>
            </Link>
          </li>
        ))}
      </ul>
      {eventos.length > 4 ? <Link href="/boletos" className={s.liga}>Ver todos los eventos</Link> : null}
    </section>
  );
}

function Llegar({ a, sf, shot, href }: { a?: Extract<StorefrontPage['sections'][number], { type: 'arrive' }>; sf: PublicStorefront; shot: Shot | null; href: string }) {
  const v = sf.facts.venue;
  const mapa = mapaDe(v);
  const id = a?.id ?? 'llegar';
  return (
    <section id={id} className={s.llegar} data-foto={shot ? '' : undefined} aria-labelledby={`${id}-h`}>
      <div>
        <Titulo id={`${id}-h`}>{a?.title ?? 'Cómo llegar'}</Titulo>
        <p className={s.sede}>
          <strong>{v?.name ?? 'Sede por anunciar'}</strong>
          {v ? <span>{[v.address, v.city].filter(Boolean).join(', ')}</span> : null}
        </p>
        {[a?.hours, a?.transport].filter(Boolean).map((t) => <p key={t}>{t}</p>)}
        <p className={s.acciones}>
          {mapa ? (
            <a className={s.boton} data-mapa="" href={mapa} target="_blank" rel="noreferrer noopener">
              Abrir en el mapa
            </a>
          ) : null}
          <Link href={href} className={s.liga}>Formas de llegar</Link>
        </p>
      </div>
      {shot ? <Foto shot={shot} /> : null}
    </section>
  );
}
