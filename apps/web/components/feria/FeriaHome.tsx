import Link from 'next/link';
import { AttractionIcon } from '@/components/AttractionIcon';
import { EventCountdown } from '@/components/EventCountdown';
import { formatPrice, type EventConfig } from '@/lib/event-config';
import {
  FERIA_2026_LINEUP,
  FERIA_2027_PALENQUE,
  FERIA_2027_TEATRO,
  FERIA_FAQ,
  FERIA_STATS,
  FERIA_UPCOMING,
  feriaNights,
} from './feria-content';
import { Confetti, FerrisWheel, Fireworks, PapelPicado } from './FeriaArt';
import styles from './FeriaHome.module.scss';

/**
 * Portada de la Feria de Puebla (tenant `feriapuebla`).
 *
 * Una sola cosa memorable: la noche de feria dibujada en el hero (rueda de la
 * fortuna iluminada, papel picado y fuegos). Lo demás es callado y se lee en
 * celular. Todo el copy viene de `EventConfig` y `feria-content.ts`; los
 * precios que se pueden comprar los respalda el inventario real en /boletos.
 */
/**
 * `salesOpen`: con la venta en línea cerrada los botones no prometen «Comprar» (en /boletos se avisa cuándo abre);
 * llevan a ver precios.
 */
export function FeriaHome({ event, salesOpen = false }: { event: EventConfig; salesOpen?: boolean }) {
  const general = event.tickets.find((t) => t.featured) ?? event.tickets[0];
  const entryCta = `${salesOpen ? 'Comprar entrada' : 'Ver boletos'} · ${formatPrice(general.price)}`;
  const nights = feriaNights(event.startsAt, event.endsAt);

  return (
    <div className={styles.root}>
      <a className={styles.skipLink} href="#boletos">
        Saltar a boletos
      </a>

      <nav className={styles.nav} aria-label="Principal">
        <Link href="/" className={styles.navBrand}>
          <span className={styles.navMark} aria-hidden>
            <FerrisWheel compact />
          </span>
          <span className={styles.navWord}>
            <span className={styles.wLine}>
              <span className={styles.wFeria}>Feria</span>{' '}
              <span className={styles.wDe}>de</span>{' '}
              <span className={styles.wPuebla}>Puebla</span>
            </span>{' '}
            <span className={styles.wYear}>2027</span>
          </span>
        </Link>
        <ul className={styles.navLinks}>
          <li>
            <a href="#recintos">Atracciones</a>
          </li>
          <li>
            <a href="#teatro">Teatro del Pueblo</a>
          </li>
          <li>
            <a href="#cartelera">Palenque</a>
          </li>
          <li>
            <a href="#boletos">Boletos</a>
          </li>
          <li>
            <a href="#llegar">Cómo llegar</a>
          </li>
        </ul>
        <Link href="/boletos" className={styles.navCta}>
          {salesOpen ? 'Comprar boletos' : 'Boletos'}
        </Link>
      </nav>

      <header className={styles.hero}>
        <div className={styles.heroArt}>
          <div className={styles.heroSky}>
            <Fireworks />
            <div className={styles.heroWheel}>
              <FerrisWheel />
            </div>
          </div>
          <PapelPicado className={styles.heroPicado} />
        </div>

        <div className={styles.heroPanel}>
          <Confetti />
          <p className={styles.heroMeta}>
            <span>{event.scheduleLabel}</span>
            <span aria-hidden>·</span>
            <span>Los Fuertes, Puebla</span>
          </p>
          <h1 className={styles.heroTitle}>
            <span className={styles.heroLight}>La fiesta más grande</span>
            <span className={styles.heroBold}>de Puebla</span>
          </h1>
          <p className={styles.heroIntro}>{event.intro}</p>

          <div className={styles.heroCountdown}>
            <p className={styles.heroCountdownLabel}>Nos vemos en:</p>
            <EventCountdown target={event.startsAt} />
          </div>

          <div className={styles.heroCtas}>
            <Link href="/boletos" className={styles.ctaPrimary}>
              {entryCta}
            </Link>
            <a href="#cartelera" className={styles.ctaGhost}>
              Ver cartelera <span aria-hidden>→</span>
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className={styles.stats} aria-label="La feria en números (edición 2026)">
          <ul className={styles.statsList}>
            {FERIA_STATS.map((s) => (
              <li key={s.label}>
                <strong>{s.value}</strong>
                <span>{s.label}</span>
              </li>
            ))}
          </ul>
          <p className={styles.statsNote}>Cifras de la edición 2026.</p>
        </section>

        <section id="recintos" className={styles.venues} aria-labelledby="recintos-h">
          <div className={styles.shell}>
            <h2 id="recintos-h" className={styles.h2}>
              Ciudad de fiesta
            </h2>
            <p className={styles.lead}>
              Entre los fuertes de Loreto y Guadalupe, donde se ganó la batalla del 5 de mayo,
              la feria levanta escenarios, pabellones y cocinas por dieciocho días.
            </p>
            <ul className={styles.bento}>
              {event.attractions.map((a, i) => (
                <li key={a.id} className={`${styles.tile} ${styles[`tile${i}`] ?? ''}`}>
                  <span className={styles.tileIcon}>
                    <AttractionIcon name={a.icon} />
                  </span>
                  <h3>{a.name}</h3>
                  <p>{a.blurb}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="teatro" className={styles.teatro} aria-labelledby="teatro-h">
          <div className={styles.shell}>
            <div className={styles.lineupHead}>
              <h2 id="teatro-h" className={styles.h2}>
                Teatro del <em>Pueblo</em>
              </h2>
              <p className={styles.lead}>
                Un concierto cada noche desde las 21:00, incluido con tu entrada general. La cartelera
                2027 se anuncia a inicios de año; cada noche se llena aquí en cuanto se confirma.
              </p>
            </div>
          </div>
          <ol className={styles.nightRail} aria-label="Noches del Teatro del Pueblo" data-scroll-x tabIndex={0}>
            {nights.map((n) => {
              const artist = FERIA_2027_TEATRO[n.iso];
              return (
                <li key={n.iso} className={styles.nightCard}>
                  <p className={styles.nightArtist}>{artist ?? 'Por anunciar'}</p>
                  <p className={styles.nightDate}>
                    {n.weekday} {n.day}
                    <br />
                    de {n.month} 2027
                  </p>
                  <Link href="/boletos" className={styles.nightLink}>
                    Entrada general <span aria-hidden>→</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>

        <section id="cartelera" className={styles.palenque} aria-labelledby="palenque-h">
          <div className={styles.shell}>
            <div className={styles.lineupHead}>
              <h2 id="palenque-h" className={styles.h2}>
                Palenque
              </h2>
              <p className={styles.lead}>
                Boletos por noche en VIP, Preferente y General. Se venden aquí mismo, con QR, en
                cuanto se anuncie cada artista.
              </p>
            </div>
          </div>
          <ol className={styles.nightRail} aria-label="Noches del Palenque" data-scroll-x tabIndex={0}>
            {nights.map((n) => {
              const artist = FERIA_2027_PALENQUE[n.iso];
              return (
                <li key={n.iso} className={`${styles.nightCard} ${styles.nightCardDark}`}>
                  <p className={styles.nightArtist}>{artist ?? 'Por anunciar'}</p>
                  <p className={styles.nightDate}>
                    {n.weekday} {n.day}
                    <br />
                    de {n.month} 2027
                  </p>
                  <span className={styles.nightSoon}>Venta con la cartelera</span>
                </li>
              );
            })}
          </ol>

          <div className={`${styles.shell} ${styles.recap}`}>
            <p className={styles.recapLabel}>Así sonó el Teatro del Pueblo en 2026</p>
            <div className={styles.marquee} aria-hidden>
              <div className={styles.marqueeTrack}>
                {[...FERIA_2026_LINEUP, ...FERIA_2026_LINEUP].map((row, i) => (
                  <span key={`${row.artist}-${i}`}>
                    {row.artist}
                    <i>{row.date}</i>
                  </span>
                ))}
              </div>
            </div>
            <ul className={styles.srOnly}>
              {FERIA_2026_LINEUP.map((row) => (
                <li key={row.artist}>
                  {row.date}: {row.artist}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="boletos" className={styles.tickets} aria-labelledby="boletos-h">
          <div className={styles.shell}>
            <h2 id="boletos-h" className={styles.h2}>
              Tu entrada
            </h2>

            <div className={styles.ticketRow}>
              <article className={styles.stub}>
                <div className={styles.stubMain}>
                  <p className={styles.stubKicker}>Entrada general · 1 día</p>
                  <p className={styles.stubPrice}>
                    {formatPrice(general.price)}
                    <span>MXN</span>
                  </p>
                  <p className={styles.stubBlurb}>{general.blurb}</p>
                  <ul className={styles.stubPerks}>
                    {general.perks.map((perk) => (
                      <li key={perk}>
                        <Check />
                        {perk}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={styles.stubSide}>
                  <span className={styles.stubQr} aria-hidden>
                    <QrGlyph />
                  </span>
                  <Link href="/boletos" className={styles.ctaPrimary}>
                    {salesOpen ? 'Comprar' : 'Ver boletos'}
                  </Link>
                </div>
              </article>

              <ul className={styles.upcoming}>
                {FERIA_UPCOMING.map((u) => (
                  <li key={u.name}>
                    <div>
                      <h3>{u.name}</h3>
                      <p>{u.blurb}</p>
                    </div>
                    <span className={styles.upcomingTag}>{u.tag}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="llegar" className={styles.arrive} aria-labelledby="llegar-h">
          <div className={`${styles.shell} ${styles.arriveGrid}`}>
            <div>
              <h2 id="llegar-h" className={styles.h2}>
                Cómo llegar
              </h2>
              <dl className={styles.arriveList}>
                <div>
                  <dt>Sede</dt>
                  <dd>
                    {event.venue.name}, zona histórica de Los Fuertes
                    <br />
                    {event.venue.city}, {event.venue.state}
                  </dd>
                </div>
                <div>
                  <dt>Horario</dt>
                  <dd>
                    {event.hoursLabel}
                    <br />
                    Teatro del Pueblo desde las 21:00
                  </dd>
                </div>
                <div>
                  <dt>Transporte</dt>
                  <dd>
                    Rutas nocturnas de transporte público y bases de taxi autorizadas durante toda
                    la feria.
                  </dd>
                </div>
              </dl>
              <a
                className={styles.ctaGhost}
                href={event.venue.mapsUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                Abrir en el mapa <span aria-hidden>→</span>
              </a>
            </div>

            <div className={styles.faq}>
              {FERIA_FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
              <p className={styles.notice}>{event.venue.exclusivityNote}</p>
            </div>
          </div>
        </section>

        <section className={styles.final} aria-labelledby="final-h">
          <PapelPicado className={styles.finalPicado} />
          <div className={styles.shell}>
            <h2 id="final-h" className={styles.finalTitle}>
              Nos vemos en la feria
            </h2>
            <p className={styles.lead}>{event.scheduleLabel} · {event.venue.name}</p>
            <Link href="/boletos" className={styles.ctaPrimary}>
              {entryCta}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/** Glifo decorativo de QR: el real se genera por boleto al pagar. */
function QrGlyph() {
  const n = 21;
  const finder = (x: number, y: number) => {
    const dx = x % 14;
    const dy = y % 14;
    if (dx > 6 || dy > 6) return null;
    if (x >= 7 && x < 14) return null;
    if (y >= 7 && y < 14) return null;
    if (x >= 14 && y >= 14) return null;
    const edge = dx === 0 || dx === 6 || dy === 0 || dy === 6;
    const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
    return edge || core;
  };
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const f = finder(x, y);
      if (f === true) cells.push({ x, y });
      else if (f === null && ((x * 7 + y * 13 + x * y) % 5 < 2)) cells.push({ x, y });
    }
  }
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width="104" height="104" shapeRendering="crispEdges" aria-hidden="true">
      {cells.map(({ x, y }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />
      ))}
    </svg>
  );
}
