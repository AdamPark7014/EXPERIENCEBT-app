import Link from 'next/link';
import { formatPrice, type EventConfig } from '@/lib/event-config';
import {
  FERIA_2026_LINEUP,
  FERIA_2027_TEATRO,
  FERIA_FAQ,
  FERIA_FOTOS,
  FERIA_STATS,
  FERIA_UPCOMING,
  feriaNights,
} from './feria-content';
import { PapelPicado } from './FeriaArt';
import { FerrisWheel } from './FeriaRueda';
import styles from './FeriaHome.module.scss';

// `sizes` pide el ancho de la foto entera: los huecos son más altos que 16:9 y la recortan.
const MEDIA = '(min-width: 960px) 960px, 100vw';

/**
 * Portada de la Feria de Puebla (tenant `feriapuebla`).
 *
 * La compra va primero: fecha, precio y botón en la primera pantalla, y la entrada justo después. Lo festivo
 * lo ponen el amarillo, el papel picado y las fotos; el resto es un solo fondo claro. Todo el copy viene de
 * `EventConfig` y `feria-content.ts`; los precios los respalda el inventario real en /boletos.
 *
 * `salesOpen`: con la venta en línea cerrada los botones no prometen «Comprar» (en /boletos se avisa cuándo abre).
 */
export function FeriaHome({ event, salesOpen = false }: { event: EventConfig; salesOpen?: boolean }) {
  const general = event.tickets.find((t) => t.featured) ?? event.tickets[0];
  // Llega con la entrada ya puesta: un paso menos.
  const comprar = `/boletos?zona=${encodeURIComponent(general.zone ?? general.id)}`;
  // La cartelera sale en cuanto haya artistas; antes eran 18 fechas vacías.
  const nights = feriaNights(event.startsAt, event.endsAt).filter((n) => FERIA_2027_TEATRO[n.iso]);

  return (
    <div className={styles.root}>
      <a className={styles.skipLink} href="#boletos">
        Saltar a boletos
      </a>

      <nav className={styles.nav} aria-label="Principal">
        <Link href="/" className={styles.navBrand}>
          <span className={styles.navMark} aria-hidden>
            <FerrisWheel />
          </span>
          <span className={styles.navWord}>Feria de Puebla</span>
        </Link>
        <ul className={styles.navLinks}>
          <li>
            <a href="#teatro">Teatro del Pueblo</a>
          </li>
          <li>
            <a href="#palenque">Palenque</a>
          </li>
          <li>
            <a href="#recintos">Atracciones</a>
          </li>
          <li>
            <a href="#llegar">Cómo llegar</a>
          </li>
          <li>
            <Link href="/recuperar">Mis boletos</Link>
          </li>
        </ul>
        <Link href={comprar} className={styles.navCta}>
          {salesOpen ? 'Comprar' : 'Boletos'}
        </Link>
      </nav>

      <header className={styles.hero}>
        <PapelPicado className={styles.heroPicado} />
        <div className={styles.heroGrid}>
          <figure className={styles.heroPhoto}>
            <img
              src="/feria/atr-noche-1600.webp"
              srcSet="/feria/atr-noche-640.webp 640w, /feria/atr-noche-1600.webp 1600w"
              sizes="(min-width: 960px) 1300px, 100vw"
              width={1600}
              height={896}
              fetchPriority="high"
              decoding="async"
              alt="Rueda de la fortuna iluminada sobre la gente en la feria (imagen ilustrativa)"
            />
          </figure>
          <div className={styles.heroText}>
            <h1>{event.tagline}</h1>
            <p className={styles.heroWhen}>
              <strong>{event.scheduleLabel}</strong>
              <span>{event.venue.name}, Los Fuertes</span>
            </p>
            <p className={styles.heroIntro}>{event.intro}</p>
            <div className={styles.heroBuy}>
              <p>
                <span>{general.name}</span>
                <strong>{formatPrice(general.price)}</strong>
              </p>
              <Link href={comprar} className={styles.cta}>
                {salesOpen ? 'Comprar entrada' : 'Ver boletos'}
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main>
        <section id="boletos" className={styles.section} aria-labelledby="boletos-h">
          <h2 id="boletos-h">Tu entrada</h2>
          <div className={styles.tickets}>
            <article className={styles.ticket}>
              <div>
                <h3>{general.name}</h3>
                <p>{general.blurb}</p>
                <ul>
                  {general.perks.map((perk) => (
                    <li key={perk}>
                      <Check />
                      {perk}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.ticketBuy}>
                <strong>{formatPrice(general.price)}</strong>
                <span>por persona</span>
                <Link href={comprar} className={styles.cta}>
                  {salesOpen ? 'Comprar' : 'Ver boletos'}
                </Link>
              </div>
            </article>
            <ul className={styles.upcoming}>
              {FERIA_UPCOMING.map((u) => (
                <li key={u.name}>
                  <h3>{u.name}</h3>
                  <p>{u.blurb}</p>
                  <span>A la venta con la cartelera</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="teatro" className={`${styles.section} ${styles.stage}`} aria-labelledby="teatro-h">
          <figure>
            <img
              src="/feria/teatro-1440.webp"
              srcSet="/feria/teatro-720.webp 720w, /feria/teatro-1440.webp 1440w"
              sizes={MEDIA}
              width={1440}
              height={810}
              loading="lazy"
              decoding="async"
              alt="Concierto de noche al aire libre, con el público frente al escenario (imagen ilustrativa)"
            />
          </figure>
          <div>
            <h2 id="teatro-h">Teatro del Pueblo</h2>
            <p>{'Un concierto cada noche desde las 9\u00a0p.\u00a0m., incluido con tu entrada.'}</p>
            {nights.length ? (
              <ol className={styles.lineup} aria-label="Cartelera 2027 del Teatro del Pueblo">
                {nights.map((n) => (
                  <li key={n.iso}>
                    <strong>{FERIA_2027_TEATRO[n.iso]}</strong> <span>{n.day} de {n.month}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <>
                <h3>En 2026 tocaron</h3>
                <ul className={styles.lineup}>
                  {FERIA_2026_LINEUP.map((row) => (
                    <li key={row.artist}>{row.artist}</li>
                  ))}
                </ul>
                <p className={styles.note}>La cartelera 2027 se anuncia a inicios de año.</p>
              </>
            )}
          </div>
        </section>

        <section id="palenque" className={`${styles.section} ${styles.stage} ${styles.flip}`} aria-labelledby="palenque-h">
          <figure>
            <img
              src="/feria/palenque-1440.webp"
              srcSet="/feria/palenque-720.webp 720w, /feria/palenque-1440.webp 1440w"
              sizes={MEDIA}
              width={1440}
              height={810}
              loading="lazy"
              decoding="async"
              alt="Palenque lleno alrededor del escenario redondo, con la banda en el centro (imagen ilustrativa)"
            />
          </figure>
          <div>
            <h2 id="palenque-h">Palenque</h2>
            <p>Los grandes del regional y el pop, en formato íntimo. Se compra aparte, un boleto por noche.</p>
            <p>Habrá lugares VIP, Preferente y General. Cada fecha sale a la venta al anunciar a su artista.</p>
          </div>
        </section>

        <section id="recintos" className={styles.section} aria-labelledby="recintos-h">
          <header>
            <h2 id="recintos-h">Todo lo que hay en la feria</h2>
            <p>Entre los fuertes de Loreto y Guadalupe, abierta de {event.hoursLabel}</p>
          </header>
          <ul className={styles.grid}>
            {event.attractions
              .filter((a) => a.id !== 'teatro' && a.id !== 'palenque' && FERIA_FOTOS[a.id])
              .map((a) => (
                <li key={a.id}>
                  <img
                    src={`/feria/atr-${a.id}-1280.webp`}
                    srcSet={`/feria/atr-${a.id}-640.webp 640w, /feria/atr-${a.id}-1280.webp 1280w`}
                    sizes="(min-width: 960px) 480px, 90vw"
                    width={1280}
                    height={720}
                    loading="lazy"
                    decoding="async"
                    alt={FERIA_FOTOS[a.id]}
                  />
                  <h3>{a.name}</h3>
                  <p>{a.blurb}</p>
                </li>
              ))}
          </ul>
          <ul className={styles.stats} aria-label="La feria en números, edición 2026">
            {FERIA_STATS.map((s) => (
              <li key={s.label}>
                <strong>{s.value}</strong> {s.label}
              </li>
            ))}
            <li className={styles.note}>Edición 2026</li>
          </ul>
        </section>

        <section id="llegar" className={`${styles.section} ${styles.arrive}`} aria-labelledby="llegar-h">
          <div>
            <h2 id="llegar-h">Cómo llegar</h2>
            <p>
              <strong>{event.venue.name}</strong>
              <br />
              Los Fuertes, {event.venue.city}. Hay rutas nocturnas y taxis.
            </p>
            <a className={styles.ctaLine} href={event.venue.mapsUrl} target="_blank" rel="noreferrer noopener">
              Abrir en el mapa
            </a>
            <figure>
              <img
                src="/feria/llegar-1440.webp"
                srcSet="/feria/llegar-720.webp 720w, /feria/llegar-1440.webp 1440w"
                sizes={MEDIA}
                width={1440}
                height={810}
                loading="lazy"
                decoding="async"
                alt="Familia entrando a la feria al atardecer, con papel picado y la rueda de la fortuna (imagen ilustrativa)"
              />
            </figure>
          </div>
          <div className={styles.faq}>
            <h2>Antes de comprar</h2>
            {FERIA_FAQ.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
            <p className={styles.note}>{event.venue.exclusivityNote}</p>
          </div>
        </section>

        <section className={styles.final} aria-labelledby="final-h">
          <div>
            <h2 id="final-h">Nos vemos en la feria</h2>
            <p>
              {event.scheduleLabel}, {event.venue.name}
            </p>
          </div>
          <Link href={comprar} className={styles.cta}>
            {salesOpen ? 'Comprar entrada' : 'Ver boletos'}
          </Link>
        </section>
      </main>
    </div>
  );
}

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
