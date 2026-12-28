import { Faltan } from '@/components/AperturaVenta';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { atraccionDe, atraccionesSinRepetir, EMPTY_PAGE_INFO, eventDays, fitWords, leerEncuadre, PAGE_LIMITS, repartirHistoria, repartirPreguntas, repartirReglas, soloRepiteHoras, type PageImageRef, type PageInfo, type StorefrontPage } from '@boletera/shared';
import { formatPrice } from '@/lib/event-config';
import { scheduleLabel, showtimesLabel, type PublicStorefront } from '@/lib/tenant-page';
import { AutoRoot, autoScene, type AutoRouteKey } from './AutoRoot';
import { aLas, aTodoLoAncho, diaLargo, esDeNoche, fechaLarga, horaDeInicio, preguntasDeDatos, textoDelEvento } from './arte';
import { bancoAncho, bancoDe, bancoDePortada, esCartel, foto, SIZES, type Shot } from './photo';
import { Bloque, Boletos, Collage, ConPareja, Elenco, Fechas, Foto, Ilustrativa, mapaDe, medida, FORMA, seccion, Titulo } from './Portada';
import p from './Portada.module.scss';
import s from './Rutas.module.scss';

/**
 * Rutas interiores del sitio de un evento: «El evento», «Cómo llegar» y «Preguntas», con el mismo lenguaje de la portada
 * (25-12-2026). La portada resume y vende; aquí va la información completa. Los textos vienen de `page.info`; si la ficha es
 * de antes o no hay, cada ruta sale con lo que la base sabe y con las verdades de la boletera, nunca vacía.
 */
type Props = { sf: PublicStorefront; page: StorefrontPage; salesOpen: boolean; preview?: string | null };

const infoDe = (page: StorefrontPage): PageInfo => page.info ?? EMPTY_PAGE_INFO;
const conPreview = (href: string, preview?: string | null) => (preview ? `${href}?preview=${encodeURIComponent(preview)}` : href);

/**
 * Fotos de una ruta, cada una una sola vez. De una foto que la página no usó no se sabe qué enseña: unos mariachis abrían una
 * noche de rock (26-12-2026). Por eso la cabecera lleva una foto descrita del cliente que hable del evento; si no alcanzan, una
 * del banco de su tema, y solo sin banco una sin describir. Abajo van las descritas, las sin describir y al final el banco.
 * Los carteles no entran: traen letras y no se recortan.
 */
const NO_ABRE = /\btac(o|os)\b|comida|food ?truck|cociner|bebida|cerveza|boletos?\b|\bqr\b|taquilla|estacionamiento|\bfilas?\b|mapa/i;
function fotosDeRuta(sf: PublicStorefront, page: StorefrontPage, ruta: number) {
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
  const delTema = bancoDePortada(autoScene(sf, page), textoDelEvento(sf, page), !propias.length && !usadas.size);
  const todas = delTema.length ? delTema : bancoDe(autoScene(sf, page), textoDelEvento(sf, page)).slice(0, 1);
  const descritas = propias.filter((k) => usadas.has(k));
  const abre = descritas.filter((k) => k !== page.hero.image?.asset && aTodoLoAncho(sf.assets[k]) && !NO_ABRE.test(usadas.get(k)!));
  const anchas = delTema.length ? [] : libres.filter((x) => aTodoLoAncho(x.src));
  const abreRuta = (r: number): Shot | undefined => {
    if (abre[r - 1]) return shot(abre[r - 1]);
    if (anchas[r - 1]) return anchas[r - 1];
    const banco = todas.map((_, i) => todas[(r - 1 + i) % todas.length]);
    return banco.find((b) => bancoAncho(b.src)) ?? banco[0] ?? anchas.at(-1);
  };
  const cabezas = [1, 2, 3].map(abreRuta);
  const cabeza = cabezas[ruta - 1]!;
  // Las demás se reparten entre las tres rutas: antes cada una enseñaba todas y el sitio parecía repetir la misma página.
  const fila = [...descritas.map(shot), ...libres, ...todas]
    .filter((x) => !cabezas.some((c) => c?.src === x.src))
    .filter((_, i) => i % 3 === ruta - 1);
  return {
    cabeza,
    otra: (): Shot | null => fila.shift() ?? null,
    /** Para el nombre de la sede: una que enseñe un lugar, sin caras de frente que el título taparía. */
    lugar: (): Shot | null => {
      const k = fila.findIndex((f) => !leerEncuadre(f.src).cara && !NO_ABRE.test(f.alt) && /pista|escenario|gradas|carpa|recinto|butacas|festival|estadio|cancha|teatro|sal[oó]n/i.test(f.alt) && !/en alto|frente al p[uú]blico|familia|amigos|j[oó]venes|ni[nñ]os/i.test(f.alt));
      return fila.splice(Math.max(0, k), 1)[0] ?? null;
    },
    /** Cuatro para un collage (tres si no alcanza), o ninguna. */
    galeria: (): Shot[] => (fila.length >= 3 ? fila.splice(0, 4) : []),
    /** Para cerrar la ruta: las de un collage si alcanzan; si no, una. */
    cierre: (): Shot[] => fila.splice(0, fila.length >= 3 ? 4 : 1),
    usar: (src: string) => {
      const k = fila.findIndex((f) => f.src === src);
      if (k !== -1) fila.splice(k, 1);
    },
  };
}

function Galeria({ page, fotos }: { page: StorefrontPage; fotos: Shot[] }) {
  return fotos.length ? <Collage title={seccion(page, 'gallery')?.title ?? 'Así se vive'} lead="" fotos={fotos} /> : null;
}

function Marco({ sf, page, salesOpen, preview, active, shot, titulo, dato, nota, children }: Props & { active: AutoRouteKey; shot: Shot; titulo: string; dato: string; nota: string; children: ReactNode }) {
  const scene = autoScene(sf, page);
  const forma = FORMA[scene];
  const par = page.theme.fontPair;
  const precios = sf.facts.offers.filter((o) => o.available).map((o) => o.price);
  // «Muy pronto a la venta» es un aviso, no una acción: el botón dice a dónde lleva.
  const boton = sf.pronto ? (precios.length ? 'Ver precios' : 'Ver boletos') : precios.length ? `${salesOpen ? 'Comprar' : 'Ver boletos'}, ${new Set(precios).size > 1 ? 'desde ' : ''}${formatPrice(Math.min(...precios))}` : 'Ver boletos';
  const otras = [
    { href: '/evento', key: 'evento', title: 'El evento', detail: 'De qué se trata, programa y precios' },
    { href: '/como-llegar', key: 'llegar', title: 'Cómo llegar', detail: 'La sede, el camino y la entrada' },
    { href: '/preguntas', key: 'preguntas', title: 'Preguntas', detail: 'Boletos, código QR y tu compra' },
  ].filter((x) => x.key !== active);
  return (
    <AutoRoot sf={sf} page={page} salesOpen={salesOpen} active={active} preview={preview}>
      <div className={`${p.portada} ${s.ruta}`} data-forma={forma} data-escena={scene} data-fuente={par} data-luz={page.theme.surface}>
        <section aria-label="Encabezado" className={s.cabeza}>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...foto(shot.src)} sizes={SIZES.cabecera} alt={shot.alt} width={1920} height={1280} fetchPriority="high" decoding="async" />
            <Ilustrativa shot={shot} />
          </figure>
          <div>
            <h1 style={medida(titulo, par, forma === 'cartel' ? { ancho: 42, max: 7, alto: 22 } : { ancho: 35, max: 7.4, alto: 24 }, { ancho: 88, max: 14.4, alto: 54 })}><ConPareja>{titulo}</ConPareja></h1>
            <p>
              <strong>{dato}</strong> {nota ? <span>{nota}</span> : null}
            </p>
            {sf.pronto ? <p>Muy pronto a la venta</p> : sf.abre ? <p>A la venta el {sf.abre}{sf.cambio ? <> <Faltan cambio={sf.cambio} /></> : null}</p> : null}
            <Link href="/boletos" className={p.boton} data-cta-cabecera="">{boton}</Link>
          </div>
        </section>
        <main>
          {children}
          <nav className={s.sigue} aria-label="Más del evento">
            <ul>
              {otras.map((o) => (
                <li key={o.href}>
                  <Link href={conPreview(o.href, preview)}>
                    <strong>{o.title}</strong> <span>{o.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </main>
      </div>
    </AutoRoot>
  );
}

// ---------------------------------------------------------------- El evento

export function RutaEvento({ sf, page, salesOpen, preview = null }: Props) {
  const { facts } = sf;
  const info = infoDe(page);
  const forma = FORMA[autoScene(sf, page)];
  const fotos = fotosDeRuta(sf, page, 1);
  const propios = repartirHistoria(page, false).ruta;
  const parrafos = propios.length ? propios : [page.hero.intro].filter(Boolean);
  const atracciones = seccion(page, 'highlights');
  // Con párrafos y programa propios, la ruta no vuelve a poner las atracciones: ya salieron en la portada.
  const yaEnPortada = info.about.length > 1 && info.program.length > 1;
  const propia = !yaEnPortada && atracciones?.image ? sf.assets[atracciones.image.asset] : undefined;
  if (propia) fotos.usar(propia);
  const horas = facts.showtimes ?? [];
  const ordinal = ['Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta'];
  const programa = info.program.length
    ? info.program
    : horas.length > 1
      ? horas.map((h, i) => ({ time: showtimesLabel([h]), title: `${ordinal[i] ?? `${i + 1}.ª`} función`, detail: 'Llega con tiempo para entrar sin prisa.' }))
      : [];
  // Una ficha vieja puede traer de más: se quedan las frases completas que caben; si no cierra en punto, va entero.
  const corto = fitWords(info.audience ?? '', PAGE_LIMITS.audienceWords);
  const publico = /[.!?]$/.test(corto) ? corto : (info.audience ?? '');
  const organiza = facts.orgName && facts.orgName.trim().toLocaleLowerCase('es-MX') !== facts.eventName.trim().toLocaleLowerCase('es-MX') ? facts.orgName : '';
  const datos = [
    { dt: 'Cuándo', dd: fechaLarga(facts) },
    facts.venue ? { dt: 'Dónde', dd: [facts.venue.name, facts.venue.city].filter(Boolean).join(', ') } : null,
    publico ? { dt: 'Para quién', dd: publico } : null,
    organiza && !info.host ? { dt: 'Organiza', dd: organiza } : null,
  ].filter((x): x is { dt: string; dd: string } => Boolean(x?.dd));
  const deHistoria = fotos.otra();
  const dePrograma = programa.length ? fotos.otra() : null;
  const cartel = sf.assets.cover;
  const deQuien: Shot | null = info.host ? (cartel ? { src: cartel, alt: page.hero.image?.asset === 'cover' ? page.hero.image.alt : `Cartel de ${facts.eventName}` } : fotos.otra()) : null;
  const deLista: Shot | null = !atracciones || yaEnPortada ? null : propia ? { src: propia, alt: atracciones.image!.alt } : fotos.otra();
  const items = atracciones && !yaEnPortada ? atraccionesSinRepetir(atracciones.items, facts.offers.map((o) => `${o.name}: ${o.description ?? ''}`), atracciones.image ? atraccionDe(atracciones.items, atracciones.image.alt) : -1) : [];
  const fechas = seccion(page, 'schedule');
  const elenco = seccion(page, 'lineup');
  const galeria = seccion(page, 'gallery');
  const llegada = seccion(page, 'arrive');
  const deDonde = fotos.lugar();
  const collage = fotos.galeria();
  return (
    <Marco sf={sf} page={page} salesOpen={salesOpen} preview={preview} active="evento" shot={fotos.cabeza} titulo={facts.eventName} dato={fechaLarga(facts)} nota={facts.venue ? [facts.venue.name, facts.venue.city].filter(Boolean).join(', ') : ''}>
      <section className={s.relato} aria-labelledby="acerca-h">
        <div>
          <Titulo id="acerca-h">De qué se trata</Titulo>
          {parrafos.map((t, i) => <p key={t} data-entrada={i === 0 ? '' : undefined}>{t}</p>)}
        </div>
        {deHistoria ? <Foto shot={deHistoria} /> : null}
        <dl>
          {datos.map((d) => (
            <div key={d.dt}>
              <dt>{d.dt}</dt>
              <dd>{d.dd}</dd>
            </div>
          ))}
        </dl>
      </section>
      {info.stats.length >= 3 ? (
        <section className={p.cifras} aria-label="En números">
          <ul>{info.stats.map((it) => <li key={it.label}><strong>{it.value}</strong>{it.label}</li>)}</ul>
        </section>
      ) : null}
      {elenco ? <Elenco e={elenco} /> : null}
      {programa.length ? (
        <section className={s.programa} data-foto={dePrograma ? '' : undefined} aria-labelledby="asi-va-h">
          {dePrograma ? <Foto shot={dePrograma} /> : null}
          <div>
            <Titulo id="asi-va-h">{esDeNoche(facts) ? 'Así va la noche' : 'Así va el día'}</Titulo>
            <ol>
              {programa.map((x) => (
                <li key={`${x.time}-${x.title}`}>
                  {x.time ? <span>{x.time}</span> : null}
                  <h3>{x.title}</h3>
                  {x.detail ? <p>{x.detail}</p> : null}
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}
      {fechas && eventDays(facts.startsAt, facts.endsAt).length > 1 ? <Fechas p={fechas} sf={sf} /> : null}
      {items.length && atracciones ? (
        <Bloque m={{ id: atracciones.id, tipo: 'lista', title: atracciones.title, lead: atracciones.lead, items: items.map((i) => ({ name: i.name, text: i.blurb })), foto: deLista, ancho: true }} molde={!deLista ? 'renglones' : aTodoLoAncho(deLista.src) ? 'plena' : 'bloque'} lado={false} collage={[]} />
      ) : null}
      {info.host ? (
        <section className={s.quien} data-cartel={cartel ? '' : undefined} aria-labelledby="quien-h">
          {deQuien ? <Foto shot={deQuien} /> : null}
          <div>
            <p>Quién lo presenta</p>
            <Titulo id="quien-h">{sf.brand.name || facts.orgName}</Titulo>
            <p>{info.host}</p>
          </div>
        </section>
      ) : null}
      {collage.length ? <Collage title={galeria?.title ?? 'Así se vive'} lead={galeria?.lead ?? ''} fotos={collage} /> : null}
      <Boletos t={seccion(page, 'tickets')} sf={sf} salesOpen={salesOpen} forma={forma} />
      {facts.venue ? (
        <Bloque
          m={{
            id: 'donde',
            tipo: 'dato',
            title: facts.venue.name,
            lead: '',
            items: [[facts.venue.address, facts.venue.city].filter(Boolean).join(', '), llegada && !soloRepiteHoras(llegada.hours, horas) ? llegada.hours : ''].filter(Boolean).map((text) => ({ name: '', text })),
            foto: deDonde,
            mapa: mapaDe(facts.venue),
            ancho: true,
          }}
          molde={deDonde ? 'banda' : 'renglones'}
          lado={false}
          collage={[]}
        />
      ) : null}
    </Marco>
  );
}

// ---------------------------------------------------------------- Cómo llegar

/** Reglas ciertas en cualquier evento de la boletera: se suman a las del evento, nunca las reemplazan. */
const REGLAS = [
  'Muestra tu código QR desde el celular; no hace falta imprimirlo.',
  'Cada código QR entra una sola vez: no compartas capturas de tu boleto.',
  'Llega con tiempo: las filas crecen cerca de la hora de inicio.',
];

export function RutaLlegar({ sf, page, salesOpen, preview = null }: Props) {
  const { facts } = sf;
  const info = infoDe(page);
  const a = seccion(page, 'arrive');
  const v = facts.venue;
  const mapa = mapaDe(v);
  const fotos = fotosDeRuta(sf, page, 2);
  const suya = a?.image && sf.assets[a.image.asset] ? { src: sf.assets[a.image.asset], alt: a.image.alt } : null;
  if (suya) fotos.usar(suya.src);
  const deSede = suya ?? fotos.otra();
  const deCamino = fotos.otra();
  const deHora = fotos.otra();
  const cierre = fotos.cierre();
  const horas = facts.showtimes ?? [];
  const inicio = horaDeInicio(facts);
  // La frase del horario sale una vez: si aconseja cuándo llegar, en el paso 3; si solo repite las horas, no sale.
  const horario = a?.hours && !soloRepiteHoras(a.hours, horas) ? a.hours : '';
  // A qué hora estar ahí. La hora de llegada se calcula solo si el evento no dio su propio consejo.
  const antes = (h: string) => {
    const [hh, mm] = h.split(':').map(Number);
    const t = (hh * 60 + mm + 1410) % 1440;
    return aLas(showtimesLabel([`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`]));
  };
  // «Llega con 30 minutos de margen» repite «Formas de llegar»: ahí sirve más la hora exacta de cada función.
  const cuando = horario && !(horas.length && /(?<!\d)30 min/i.test(horario))
    ? [{ name: '', text: horario }]
    : horas.length > 1
      ? horas.map((h) => ({ name: `Función de ${aLas(showtimesLabel([h])).replace(/^a /, '')}`, text: `Llega ${antes(h)} para entrar sin prisa.` }))
      : inicio
        ? diaLargo(facts)
          ? [{ name: `Empieza ${aLas(inicio)}`, text: 'Llega 30 minutos antes para entrar sin prisa.' }]
          : [{ name: 'Media hora antes', text: 'Revisa la hora del día que elegiste y llega 30 minutos antes para entrar sin prisa.' }]
        : [];
  // «Llega con tiempo» ya lo dice «A qué hora llegar»: aquí solo queda lo que habla del camino.
  const soloHora = (t: { title: string; detail: string }) =>
    /\d+ min|margen|con tiempo|temprano|con calma|sin prisa/i.test(`${t.title} ${t.detail}`) &&
    !/\bauto|coche|cami[oó]n|autob[uú]s|taxi|estaciona|transporte|metro|\bruta|calle|avenida|bulevar|mapa|acceso|puerta/i.test(`${t.title} ${t.detail}`);
  const delCamino = cuando.length ? info.transport.filter((t) => !soloHora(t)) : info.transport;
  const formas = info.transport.length
    ? delCamino.length ? delCamino : info.transport
    : [
        ...(a?.transport ? [{ title: 'El camino', detail: a.transport }] : []),
        { title: 'Ubica la sede', detail: 'Abre el mapa desde tu celular y sigue la ruta hasta la entrada principal.' },
        ...(cuando.length ? [] : [{ title: 'Llega con margen', detail: 'Calcula al menos 30 minutos antes de la hora de inicio para estacionarte y entrar sin prisa.' }]),
      ];
  const suyas = repartirReglas(info.rules, a?.notice ?? '').ruta;
  const reglas = [...suyas, ...REGLAS.filter((r) => !suyas.some((x) => /qr/i.test(x) && /qr/i.test(r))), 'Lleva el celular con batería: ahí van tus boletos.'].slice(0, 6);
  const pasos = [
    { title: 'Compra en línea', detail: 'Elige tu boleto y paga en este sitio, el oficial del evento.' },
    { title: 'Recibe tu QR', detail: 'Llega a tu correo al confirmarse el pago y queda en tu cuenta.' },
    { title: 'Llega con margen', detail: cuando.length ? 'Así te estacionas, encuentras la entrada y alcanzas buen lugar.' : 'Calcula 30 minutos antes de la hora de inicio.' },
    { title: 'Muestra tu QR', detail: 'Desde el celular, con el brillo arriba. Cada código entra una vez.' },
  ];
  return (
    <Marco sf={sf} page={page} salesOpen={salesOpen} preview={preview} active="llegar" shot={fotos.cabeza} titulo="Cómo llegar" dato={v?.name ?? 'Sede por anunciar'} nota={v ? [v.address, v.city].filter(Boolean).join(', ') : 'En cuanto se confirme la sede la verás aquí.'}>
      <section className={s.sede} aria-labelledby="sede-h">
        <div>
          <Titulo id="sede-h">{v?.name ?? 'Sede por anunciar'}</Titulo>
          {v ? <p>{[v.address, v.city, v.state].filter((x, i, t) => x && t.indexOf(x) === i).join(', ')}</p> : null}
          <p>
            <strong>{scheduleLabel(facts.startsAt, facts.endsAt)}</strong> {horas.length > 1 ? `Funciones: ${showtimesLabel(horas)}` : inicio && diaLargo(facts) ? `Empieza ${aLas(inicio)}` : ''}
          </p>
          {mapa ? <a className={p.boton} data-mapa="" href={mapa} target="_blank" rel="noreferrer noopener">Abrir en el mapa</a> : null}
        </div>
        {deSede ? <Foto shot={deSede} /> : null}
      </section>
      <section className={s.pasos} aria-labelledby="pasos-h">
        <Titulo id="pasos-h">De la compra a la puerta</Titulo>
        <ol>
          {pasos.map((x, i) => (
            <li key={x.title}>
              <span aria-hidden="true">{i + 1}</span>
              <h3>{x.title}</h3>
              <p>{x.detail}</p>
            </li>
          ))}
        </ol>
      </section>
      <Bloque m={{ id: 'formas', tipo: 'lista', title: 'Formas de llegar', lead: '', items: formas.map((t) => ({ name: t.title, text: t.detail })), foto: deCamino, ancho: false }} molde={deCamino ? 'bloque' : 'renglones'} lado collage={[]} />
      {cuando.length ? <Bloque m={{ id: 'hora', tipo: 'lista', title: 'A qué hora llegar', lead: '', items: cuando, foto: deHora, ancho: true }} molde={deHora ? 'banda' : 'renglones'} lado={false} collage={[]} /> : null}
      {info.services.length ? (
        <section className={s.servicios} aria-labelledby="servicios-h">
          <Titulo id="servicios-h">En la sede</Titulo>
          <ul>
            {info.services.map((x) => (
              <li key={x.title}>
                <h3>{x.title}</h3>
                <p>{x.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Galeria page={page} fotos={cierre} />
      <section className={s.reglas} aria-labelledby="reglas-h">
        <Titulo id="reglas-h">Antes de entrar</Titulo>
        <ul>{reglas.map((r) => <li key={r}>{r}</li>)}</ul>
      </section>
    </Marco>
  );
}

// ---------------------------------------------------------------- Preguntas

/** Preguntas de la compra: valen para cualquier evento de la boletera (no las escribe la IA). */
const DE_COMPRA: { q: string; a: ReactNode; transfiere?: true }[] = [
  { q: '¿Cómo recibo mis boletos?', a: 'Llegan a tu correo en cuanto se confirma el pago, con un código QR por boleto. También los ves en tu cuenta.' },
  { q: '¿Puedo comprar para varias personas a la vez?', a: 'Sí. Cada boleto trae su propio código QR: pueden entrar juntos con los tuyos o le pasas el suyo a cada quien.' },
  { transfiere: true, q: '¿Puedo pasarle un boleto a otra persona?', a: <>Sí. Entra a <Link href="/cuenta">tu cuenta</Link>, abre la orden y transfiere el boleto a quien lo va a usar.</> },
  { q: '¿No me llegó el correo?', a: <>Revisa la carpeta de correo no deseado. Si no está, entra a <Link href="/cuenta">tu cuenta</Link> con el mismo correo de la compra: ahí están tus boletos.</> },
];
const DEL_DIA: { q: string; a: ReactNode }[] = [
  { q: '¿Tengo que imprimir mis boletos?', a: 'No. Muestra el código QR desde tu celular en la entrada; súbele el brillo a la pantalla.' },
  { q: '¿Puedo usar el mismo QR dos veces?', a: 'No. Cada código QR entra una sola vez y cambia cada 15 segundos, así que una captura de pantalla no sirve.' },
  { q: '¿Y si ese día no traigo mi celular?', a: 'Abre tu cuenta desde otro teléfono con el correo de la compra. Tus boletos siguen ahí, con su código QR.' },
];

export function RutaPreguntas({ sf, page, salesOpen, preview = null, transfiere = false }: Props & { transfiere?: boolean }) {
  const info = infoDe(page);
  const a = seccion(page, 'arrive');
  const reparto = repartirPreguntas(a?.faq ?? [], info.faq);
  // Fecha, lugar y precio: los que la portada no alcanzó a contestar.
  const deDatos = preguntasDeDatos(sf, [...reparto.portada, ...info.faq]).slice(Math.max(0, 6 - reparto.portada.length));
  const delEvento = [...reparto.ruta, ...deDatos];
  const fotos = fotosDeRuta(sf, page, 3);
  const [segura, deEvento, deDia] = [fotos.otra(), fotos.otra(), fotos.otra()];
  const cierre = fotos.cierre();
  const grupo = (id: string, titulo: string, items: { q: string; a: ReactNode }[], shot: Shot | null, tono?: 'color') =>
    items.length ? (
      <section className={p.dudas} data-tono={tono} data-foto={shot ? '' : undefined} aria-labelledby={`${id}-h`}>
        <div className={s.rotulo}>
          <Titulo id={`${id}-h`}>{titulo}</Titulo>
          {shot ? <Foto shot={shot} /> : null}
        </div>
        <div>
          {items.map((f, i) => (
            <details key={f.q} open={i === 0}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    ) : null;
  const mapa = mapaDe(sf.facts.venue);
  return (
    <Marco sf={sf} page={page} salesOpen={salesOpen} preview={preview} active="preguntas" shot={fotos.cabeza} titulo="Preguntas frecuentes" dato={sf.facts.eventName} nota={fechaLarga(sf.facts)}>
      {grupo('evento', 'Sobre el evento', delEvento, deEvento)}
      {grupo('compra', 'Sobre tu compra', DE_COMPRA.filter((f) => !f.transfiere || transfiere), null, 'color')}
      <Bloque
        m={{
          id: 'segura',
          tipo: 'lista',
          title: 'Compra segura',
          lead: '',
          items: [
            { name: '', text: a?.notice || 'Compra solo en este sitio o en taquillas autorizadas. Cada código QR entra una sola vez.' },
            { name: '', text: 'Tu boleto queda guardado en tu cuenta aunque borres el correo.' },
          ],
          foto: segura,
          ancho: true,
        }}
        molde={segura ? 'banda' : 'renglones'}
        lado={false}
        collage={[]}
      />
      {grupo('dia', 'El día del evento', DEL_DIA, deDia)}
      <Boletos t={seccion(page, 'tickets')} sf={sf} salesOpen={salesOpen} forma={FORMA[autoScene(sf, page)]} />
      <Galeria page={page} fotos={cierre} />
      <section className={s.ayuda} aria-labelledby="ayuda-h">
        <Titulo id="ayuda-h">¿Sigues con dudas?</Titulo>
        <ul>
          <li><Link href="/ayuda" className={p.liga}>Centro de ayuda</Link> {transfiere ? 'Cómo comprar, entrar al evento y pasarle un boleto a alguien más.' : 'Cómo comprar y entrar al evento.'}</li>
          <li><Link href="/recuperar" className={p.liga}>Recuperar mis boletos</Link> Escribe el correo de tu compra y te reenviamos el enlace.</li>
          {mapa ? <li><a href={mapa} data-mapa="" target="_blank" rel="noreferrer noopener" className={p.liga}>Abrir en el mapa</a> {[sf.facts.venue!.name, sf.facts.venue!.city].filter(Boolean).join(', ')}.</li> : null}
        </ul>
      </section>
    </Marco>
  );
}
