import Link from 'next/link';
import type { ReactNode } from 'react';
import { mismaPregunta, perksForOffer, yaDicho, type PageInfo, type TicketsSection } from '@boletera/shared';
import { formatPrice } from '@/lib/event-config';
import { showtimesLabel, type PublicStorefront } from '@/lib/tenant-page';
import { AutoIcon3D } from './AutoIcon';
import { aLas, diaLargo, esDeNoche, horaDeInicio } from './arte';
import arte from './Arte.module.scss';
import base from './AutoHome.module.scss';
import styles from './Contenido.module.scss';
import { esDelBanco, foto, SIZES, type Shot } from './photo';

/**
 * Secciones de la portada que arma el código con lo que la base y la ficha ya saben (Adam, 25-12-2026: «muy poco
 * contenido»): de qué se trata, funciones con su horario, boletos comparados, compra en pasos y preguntas. Cada una sale
 * solo si hay datos; en el teléfono las tarjetas se deslizan y las preguntas van plegadas.
 */

function Ilustracion({ shot, className }: { shot: Shot; className: string }) {
  return (
    <figure className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...foto(shot.src)} sizes={SIZES.full} alt={shot.alt} width={1440} height={960} loading="lazy" decoding="async" />
      {esDelBanco(shot.src) ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
    </figure>
  );
}

export function Historia({ parrafos, presenta, shot, dibujo, tone, href }: { parrafos: string[]; presenta: string; shot: Shot | null; dibujo: ReactNode; tone: string; href: string }) {
  if (!parrafos.length) return null;
  return (
    <section id="de-que-se-trata" className={`${base.block} ${tone}`} aria-labelledby="historia-h">
      <div className={`${base.shell} ${styles.historia}`}>
        <div>
          <h2 id="historia-h" className={base.h2}>
            De qué se trata
          </h2>
          {parrafos.map((p, i) => (
            <p key={p} className={i === 0 ? styles.entrada : styles.parrafo}>
              {p}
            </p>
          ))}
          {presenta ? (
            <p className={styles.presenta}>
              Presenta <strong>{presenta}</strong>
            </p>
          ) : null}
          <Link href={href} className={base.ctaGhost}>
            Conoce el evento <span aria-hidden="true">→</span>
          </Link>
        </div>
        {shot ? <Ilustracion shot={shot} className={styles.foto} /> : <figure className={`${styles.foto} ${base.sceneFrame}`}>{dibujo}</figure>}
      </div>
    </section>
  );
}

const ORDINAL = ['Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta'];

/** Varias funciones: una tarjeta por horario. Una sola: los momentos del evento, sin el detalle que cuenta «El evento». */
export function Horario({ sf, program, shot, tone }: { sf: PublicStorefront; program: PageInfo['program']; shot: Shot | null; tone: string }) {
  const { facts } = sf;
  const horas = facts.showtimes ?? [];
  const dia = diaLargo(facts);
  if (!dia) return null;
  const noche = esDeNoche(facts);
  const funciones = horas.length > 1;
  if (!funciones && program.length < 3) return null;
  const empieza = horaDeInicio(facts);
  return (
    <section id="horario" className={`${base.block} ${tone}`} aria-labelledby="horario-h">
      <div className={`${base.shell} ${shot ? styles.horario : ''}`}>
        {shot ? <Ilustracion shot={shot} className={styles.foto} /> : null}
        <div>
        <h2 id="horario-h" className={base.h2}>
          {funciones ? 'Funciones y horarios' : noche ? 'Cómo va la noche' : 'Cómo va el día'}
        </h2>
        <p className={base.lead}>{funciones || !empieza ? `${dia}.` : `${dia}. Empieza ${aLas(empieza)}`}</p>
        <ol className={`${styles.fila} ${styles.horas}`}>
          {funciones
            ? horas.map((h, i) => (
                <li key={h}>
                  <span className={base.factIcon}>
                    <AutoIcon3D name="clock" />
                  </span>
                  <strong className={styles.hora}>{showtimesLabel([h])}</strong>
                  <h3>{ORDINAL[i] ?? `${i + 1}.ª`} función</h3>
                  <Link href="/boletos">
                    Elegir función <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))
            : program.slice(0, 4).map((p, i) => (
                <li key={`${p.time}-${p.title}`}>
                  <span className={base.factIcon}>
                    <AutoIcon3D name={(['ticket', 'star', 'sparkle', 'heart'] as const)[i]} />
                  </span>
                  <strong className={styles.momento}>{p.time}</strong>
                  <h3>{p.title}</h3>
                </li>
              ))}
        </ol>
        </div>
      </div>
    </section>
  );
}

const iconoBoleto = (nombre: string) => (/ni[ñn]|infant/i.test(nombre) ? 'kids' : /vip|prefer|oro|platin/i.test(nombre) ? 'star' : 'ticket');

/** Los boletos lado a lado: precio, para qué es y qué trae cada uno. Lo que es de todos se dice una vez, abajo. */
export function Comparador({ s, sf, salesOpen, shot, tone }: { s: TicketsSection; sf: PublicStorefront; salesOpen: boolean; shot: Shot | null; tone: string }) {
  const offers = sf.facts.offers.filter((o) => o.available).slice(0, 6);
  const nombres = offers.map((o) => o.name);
  const listas = offers.map((o) => perksForOffer(s.perks, o.name, nombres));
  const deTodos = listas[0].filter((p) => listas.every((l) => l.includes(p)));
  // Sin nada propio en ningún boleto, lo de todos va dentro de cada tarjeta: vacías no ayudan a escoger.
  const vacias = offers.every((o, i) => !o.description && listas[i].length === deTodos.length);
  const conFoto = shot && offers.length <= 3;
  return (
    <section id={s.id} className={`${base.block} ${tone}`} aria-labelledby={`${s.id}-h`}>
      <div className={base.shell}>
        <h2 id={`${s.id}-h`} className={base.h2}>
          {s.title}
        </h2>
        <p className={`${base.lead} ${styles.sobraEnTelefono}`}>Compara y escoge el que va contigo.</p>
        <div className={conFoto ? styles.conFoto : undefined} data-count={offers.length}>
          {conFoto ? <Ilustracion shot={shot} className={styles.fotoBoletos} /> : null}
          <ul className={`${styles.fila} ${styles.boletos}`} data-count={offers.length} data-scroll-x="">
            {offers.map((o, i) => {
              const suyos = listas[i].filter((p) => (vacias || !deTodos.includes(p)) && !(o.description && yaDicho(p, [o.description])));
              return (
                <li key={`${o.zone}-${o.name}`}>
                  <span className={base.factIcon}>
                    <AutoIcon3D name={iconoBoleto(o.name)} />
                  </span>
                  <h3>{o.name}</h3>
                  <p className={styles.precio}>
                    {formatPrice(o.price)} <span>MXN</span>
                  </p>
                  {o.description ? <p>{o.description}</p> : null}
                  {suyos.length ? (
                    <ul>
                      {suyos.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  ) : null}
                  <Link href="/boletos" className={base.ctaPrimary} aria-label={`${salesOpen ? 'Comprar' : 'Ver boletos'}: ${o.name}`}>
                    {salesOpen ? 'Comprar' : 'Ver boletos'}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        {deTodos.length && !vacias ? (
          <p className={styles.deTodos}>
            <strong>Con cualquier boleto:</strong> {deTodos.map((p) => p.replace(/\.$/, '')).join(' · ')}
          </p>
        ) : null}
        <h3 className={styles.enPasos}>Compra en tres pasos</h3>
        <ListaPasos sf={sf} conMapa={false} />
      </div>
    </section>
  );
}

function ListaPasos({ sf, conMapa }: { sf: PublicStorefront; conMapa: boolean }) {
  const varios = sf.facts.offers.filter((o) => o.available).length > 1;
  const funciones = (sf.facts.showtimes ?? []).length > 1;
  const elige = conMapa ? 'Toca tu zona en el recinto y ve la vista desde ahí.' : funciones ? 'La función, el tipo de boleto y cuántos van.' : varios ? 'El tipo de boleto y cuántas personas van.' : 'Di cuántas personas van.';
  const pasos = [
    { icon: conMapa ? ('seat' as const) : ('ticket' as const), title: 'Escoge', text: elige },
    { icon: 'shield' as const, title: 'Paga en línea', text: 'El cobro se hace en este sitio, sin filas.' },
    { icon: 'qr' as const, title: 'Entra con tu celular', text: 'Tus códigos QR llegan por correo; no se imprimen.' },
  ];
  return (
    <ol className={styles.pasos}>
      {pasos.map((p) => (
        <li key={p.title}>
          <span className={base.factIcon}>
            <AutoIcon3D name={p.icon} />
          </span>
          <div>
            <strong>{p.title}</strong>
            <p>{p.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Los pasos en su propia sección, cuando no hay boletos que comparar (un solo boleto o venta por mapa). */
export function Pasos({ sf, conMapa, shot, tone }: { sf: PublicStorefront; conMapa: boolean; shot: Shot | null; tone: string }) {
  return (
    <section id="compra" className={`${base.block} ${tone}`} aria-labelledby="compra-h">
      <div className={`${base.shell} ${shot ? styles.horario : ''}`}>
        {shot ? <Ilustracion shot={shot} className={styles.foto} /> : null}
        <div>
          <h2 id="compra-h" className={base.h2}>
            Compra en tres pasos
          </h2>
          <ListaPasos sf={sf} conMapa={conMapa} />
        </div>
      </div>
    </section>
  );
}

/** Preguntas que la base contesta sola; solo las que la ficha no trae ya con otras palabras. */
export function preguntasDeDatos(sf: PublicStorefront, ya: readonly { q: string }[]): { q: string; a: string }[] {
  const { facts } = sf;
  const horas = facts.showtimes ?? [];
  const dia = diaLargo(facts);
  const inicio = horas.length ? showtimesLabel(horas) : horaDeInicio(facts);
  const offers = facts.offers.filter((o) => o.available);
  const tema = (re: RegExp) => ya.some((f) => re.test(f.q));
  const out: { q: string; a: string }[] = [];
  if (dia && inicio && !tema(/hora|cu[aá]ndo|funci[oó]n/i)) {
    out.push({ q: '¿Qué día es y a qué hora empieza?', a: horas.length > 1 ? `${dia}, con ${horas.length} funciones: ${inicio}` : `${dia}, ${aLas(inicio)}` });
  }
  if (facts.venue && !tema(/d[oó]nde|sede|lugar/i)) {
    out.push({ q: '¿En qué lugar es?', a: `En ${[facts.venue.name, facts.venue.address, facts.venue.city].filter(Boolean).join(', ')}.` });
  }
  if (offers.length && !tema(/cu[aá]nto cuesta|precio/i)) {
    out.push({ q: '¿Cuánto cuesta entrar?', a: `${offers.map((o) => `${o.name}: ${formatPrice(o.price)}`).join('. ')}. Precios en pesos mexicanos.` });
  }
  return out.filter((f) => !ya.some((y) => mismaPregunta(y.q, f.q)));
}

export function Preguntas({ items, shot, dibujo, tone, href }: { items: { q: string; a: string }[]; shot: Shot | null; dibujo: ReactNode; tone: string; href: string }) {
  if (!items.length) return null;
  return (
    <section id="dudas" className={`${base.block} ${tone}`} aria-labelledby="dudas-h">
      <div className={`${base.shell} ${styles.dudas}`}>
        {shot ? (
          <Ilustracion shot={shot} className={`${styles.foto} ${styles.fotoDudas}`} />
        ) : (
          <figure className={`${styles.foto} ${styles.fotoDudas} ${styles.sobraEnTelefono} ${base.sceneFrame}`}>{dibujo}</figure>
        )}
        <div>
          <h2 id="dudas-h" className={base.h2}>
            Antes de comprar
          </h2>
          <div className={`${base.faq} ${styles.lista}`}>
            {items.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
          <Link href={href} className={styles.mas}>
            Más preguntas <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
