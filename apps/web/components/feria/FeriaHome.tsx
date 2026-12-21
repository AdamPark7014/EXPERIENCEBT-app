import Link from 'next/link';
import { AttractionIcon } from '@/components/AttractionIcon';
import { EventCountdown } from '@/components/EventCountdown';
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
        <figure
          className={styles.heroArt}
          role="img"
          aria-label="Rueda de la fortuna iluminada de noche, con papel picado y fuegos artificiales"
        >
          <div className={styles.heroSky}>
            <Fireworks />
            <div className={styles.heroWheel}>
              <FerrisWheel />
            </div>
          </div>
          <PapelPicado className={styles.heroPicado} />
        </figure>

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
            <a href="#teatro" className={styles.ctaGhost}>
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
                  {FERIA_FOTOS[a.id] ? (
                    <img
                      className={styles.tilePhoto}
                      src={`/feria/atr-${a.id}-1280.webp`}
                      srcSet={`/feria/atr-${a.id}-640.webp 640w, /feria/atr-${a.id}-1280.webp 1280w`}
                      sizes={i === 0 ? '(min-width: 1040px) 1100px, (min-width: 720px) 600px, 300px' : '(min-width: 1900px) 800px, (min-width: 720px) 600px, 300px'}
                      width={1280}
                      height={i === 0 ? 1280 : 720}
                      loading="lazy"
                      decoding="async"
                      alt={FERIA_FOTOS[a.id]}
                    />
                  ) : (
                    <span className={styles.tileIcon}>
                      <AttractionIcon name={a.icon} />
                    </span>
                  )}
                  <div className={styles.tileBody}>
                    <h3>{a.name}</h3>
                    <p>{a.blurb}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="teatro" className={styles.teatro} aria-labelledby="teatro-h">
          <div className={`${styles.shell} ${styles.stage}`}>
            <figure className={styles.stagePhoto}>
              <img
                src="/feria/teatro-1440.webp"
                srcSet="/feria/teatro-720.webp 720w, /feria/teatro-1440.webp 1440w"
                sizes="(min-width: 760px) 760px, calc(100vw - 40px)"
                width={1440}
                height={810}
                loading="lazy"
                decoding="async"
                alt="Concierto de noche al aire libre, con el público frente al escenario (imagen ilustrativa)"
              />
            </figure>
            <div className={styles.stageCopy}>
              <h2 id="teatro-h" className={`${styles.h2} ${styles.stageTitle}`}>
                Teatro del <em>Pueblo</em>
              </h2>
              <ul className={styles.facts}>
                <li>
                  <FactIcon name="mic" />
                  Un concierto cada noche
                </li>
                <li>
                  <FactIcon name="clock" />
                  Desde las 21:00
                </li>
                <li>
                  <FactIcon name="ticket" />
                  Incluido con tu entrada
                </li>
              </ul>
            </div>
          </div>
          <NightStrip
            nights={nights}
            artists={FERIA_2027_TEATRO}
            label="Noches del Teatro del Pueblo"
            note="Cartelera 2027 a inicios de año"
            href="/boletos"
          />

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
            <ul className={styles.recapList}>
              {FERIA_2026_LINEUP.map((row) => (
                <li key={row.artist}>
                  <strong>{row.artist}</strong> <span>{row.date}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="cartelera" className={styles.palenque} aria-labelledby="palenque-h">
          <div className={`${styles.shell} ${styles.stage} ${styles.stageFlip}`}>
            <figure className={styles.stagePhoto}>
              <img
                src="/feria/palenque-1440.webp"
                srcSet="/feria/palenque-720.webp 720w, /feria/palenque-1440.webp 1440w"
                sizes="(min-width: 760px) 760px, calc(100vw - 40px)"
                width={1440}
                height={810}
                loading="lazy"
                decoding="async"
                alt="Palenque lleno alrededor del escenario redondo, con la banda en el centro (imagen ilustrativa)"
              />
            </figure>
            <div className={styles.stageCopy}>
              <h2 id="palenque-h" className={`${styles.h2} ${styles.stageTitle}`}>
                Palenque
              </h2>
              <ul className={styles.facts}>
                <li>
                  <FactIcon name="seat" />
                  VIP, Preferente y General
                </li>
                <li>
                  <FactIcon name="qr" />
                  Boleto por noche, con QR
                </li>
                <li>
                  <FactIcon name="bell" />
                  A la venta con cada artista
                </li>
              </ul>
            </div>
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
                    <img
                      src={`/feria/atr-${u.photo}-640.webp`}
                      width={640}
                      height={360}
                      loading="lazy"
                      decoding="async"
                      alt={u.alt}
                    />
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
              <figure className={styles.arrivePhoto}>
                <img
                  src="/feria/llegar-1440.webp"
                  srcSet="/feria/llegar-720.webp 720w, /feria/llegar-1440.webp 1440w"
                  sizes="(min-width: 760px) 760px, calc(100vw - 40px)"
                  width={1440}
                  height={810}
                  loading="lazy"
                  decoding="async"
                  alt="Familia entrando a la feria al atardecer, con papel picado y la rueda de la fortuna (imagen ilustrativa)"
                />
              </figure>
              <ul className={styles.arriveList}>
                <li>
                  <FactIcon name="pin" />
                  <span>
                    <strong>{event.venue.name}</strong>
                    Los Fuertes, {event.venue.city}
                  </span>
                </li>
                <li>
                  <FactIcon name="clock" />
                  <span>
                    <strong>{event.hoursLabel}</strong>
                  </span>
                </li>
                <li>
                  <FactIcon name="bus" />
                  <span>
                    <strong>Rutas nocturnas y taxis</strong>
                  </span>
                </li>
              </ul>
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
              <p className={styles.notice}>
                <FactIcon name="shield" />
                <span>{event.venue.exclusivityNote}</span>
              </p>
            </div>
          </div>
        </section>

        <section className={styles.final} aria-labelledby="final-h">
          <PapelPicado className={styles.finalPicado} />
          <div className={`${styles.shell} ${styles.finalGrid}`}>
            <div>
            <h2 id="final-h" className={styles.finalTitle}>
              Nos vemos en la feria
            </h2>
            <p className={styles.lead}>{event.scheduleLabel} · {event.venue.name}</p>
            <Link href="/boletos" className={styles.ctaPrimary}>
              {entryCta}
            </Link>
            </div>
            <figure className={styles.finalPhoto}>
              <img
                src="/feria/atr-noche-1600.webp"
                srcSet="/feria/atr-noche-640.webp 640w, /feria/atr-noche-1600.webp 1600w"
                sizes="(min-width: 760px) 760px, calc(100vw - 40px)"
                width={1280}
                height={720}
                loading="lazy"
                decoding="async"
                alt="Rueda de la fortuna iluminada sobre la gente en la feria (imagen ilustrativa)"
              />
            </figure>
          </div>
        </section>
      </main>
    </div>
  );
}

/** Calendario compacto de noches: mientras no haya cartelera, una fecha por noche (no 18 tarjetas «Por anunciar»). */
function NightStrip({
  nights,
  artists,
  label,
  note,
  href,
}: {
  nights: ReturnType<typeof feriaNights>;
  artists: Record<string, string>;
  label: string;
  note: string;
  href?: string;
}) {
  return (
    <div className={`${styles.shell} ${styles.strip}`}>
      <p className={styles.stripNote}>
        <FactIcon name="calendar" />
        {note}
      </p>
      <ol className={styles.stripDays} aria-label={label}>
        {nights.map((n) => {
          const artist = artists[n.iso];
          const body = (
            <>
              <span className={styles.dayName}>{n.weekday.slice(0, 3)}</span>
              <span className={styles.dayNum}>{n.day}</span>
              <span className={styles.srOnly}>de {n.month}</span>
              {artist ? <span className={styles.dayArtist}>{artist}</span> : null}
            </>
          );
          return (
            <li key={n.iso}>
              {href ? (
                <Link href={href} className={styles.day}>
                  {body}
                </Link>
              ) : (
                <span className={styles.day}>{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const FACT_PATHS: Record<string, string> = {
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z M19 11a7 7 0 0 1-14 0 M12 18v3',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2',
  ticket: 'M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z M14 6v12',
  seat: 'M6 4h12v8H6Z M4 12h16v4H4Z M6 16v4 M18 16v4',
  qr: 'M4 4h6v6H4Z M14 4h6v6h-6Z M4 14h6v6H4Z M14 14h2v2h-2Z M18 18h2v2h-2Z M14 18h2 M18 14h2',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4Z M10 21h4',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  bus: 'M5 4h14v12H5Z M5 11h14 M7 16v3 M17 16v3 M8 13.5h.01 M16 13.5h.01',
  shield: 'M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6Z M9 12l2 2 4-4',
  calendar: 'M4 6h16v14H4Z M4 10h16 M8 3v4 M16 3v4',
};

function FactIcon({ name }: { name: keyof typeof FACT_PATHS }) {
  return (
    <span className={styles.factIcon} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <path d={FACT_PATHS[name]} />
      </svg>
    </span>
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
