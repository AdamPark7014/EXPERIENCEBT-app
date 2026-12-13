import Link from 'next/link';
import { LogoMark } from './Logo';
import styles from './BrandHero.module.css';

/**
 * Portada en dos columnas (12-12-2026, referencia de Adam: sitio de Arta).
 * Izquierda: titular grande en cromo y las dos acciones. Derecha: mosaico de
 * fotos del día del evento y un boleto de muestra encima, para que se entienda
 * en un vistazo qué vendemos. Negro y plata: identidad ExperienceBT.
 */
export function BrandHero() {
  return (
    <section className={styles.hero} aria-labelledby="portada-titulo">
      <div className={styles.glow} aria-hidden />
      <div className={styles.grid}>
        <div className={styles.copy}>
          <p className={styles.kicker}>
            <span className={styles.dot} aria-hidden />
            Boletería, taquilla y acceso
          </p>
          <h1 id="portada-titulo" className={styles.title}>
            La boletería <span className={styles.titleSoft}>detrás del show.</span>
          </h1>
          <p className={styles.lead}>
            Vende en línea con tu dominio, cobra en taquilla y valida cada acceso
            en la puerta. Un solo sistema, con tu marca.
          </p>
          <div className={styles.actions}>
            <Link href="/contacto" className={styles.primary}>
              Hablar con nosotros
            </Link>
            <Link href="/servicios" className={styles.ghost}>
              Ver servicios
            </Link>
          </div>
        </div>

        <div className={styles.visual}>
          <div className={styles.mosaic}>
            <figure className={`${styles.tile} ${styles.tileTall}`}>
              <img src="/media/hero-01.jpg" alt="Público frente al escenario durante un concierto" width={2560} height={1440} fetchPriority="high" decoding="async" />
            </figure>
            <figure className={styles.tile}>
              <img src="/media/sec-acceso-720.webp" srcSet="/media/sec-acceso-720.webp 720w, /media/sec-acceso-1080.webp 1080w, /media/sec-acceso-1440.webp 1440w" sizes="(min-width: 62rem) 45vw, 100vw" alt="Personal validando boletos en el acceso" width={720} height={480} loading="lazy" decoding="async" />
            </figure>
            <figure className={styles.tile}>
              <img src="/media/sec-taquilla-720.webp" srcSet="/media/sec-taquilla-720.webp 720w, /media/sec-taquilla-1080.webp 1080w, /media/sec-taquilla-1440.webp 1440w" sizes="(min-width: 62rem) 45vw, 100vw" alt="Taquilla cobrando con terminal a un asistente" width={720} height={480} loading="lazy" decoding="async" />
            </figure>
          </div>

          <div className={styles.ticket} aria-hidden>
            <div className={styles.ticketHead}>
              <LogoMark gid="ebt-logo-hero-ticket" className={styles.ticketMark} />
              <span className={styles.ticketBrand}>Pase general</span>
              <span className={styles.ticketOk}>
                <svg viewBox="0 0 16 16" width="14" height="14"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Validado
              </span>
            </div>
            <div className={styles.ticketBody}>
              <svg className={styles.qr} viewBox="0 0 21 21" shapeRendering="crispEdges">
                {QR.map(([x, y]) => (
                  <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
                ))}
              </svg>
              <dl className={styles.ticketMeta}>
                <div><dt>Acceso</dt><dd>Puerta 2</dd></div>
                <div><dt>Zona</dt><dd>General</dd></div>
                <div><dt>Firma</dt><dd>QR único</dd></div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* Patrón decorativo con forma de QR (no codifica nada). */
const QR: Array<[number, number]> = (() => {
  const cells: Array<[number, number]> = [];
  const finder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 7; x++) {
        const edge = x === 0 || y === 0 || x === 6 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        if (edge || core) cells.push([ox + x, oy + y]);
      }
  };
  finder(0, 0);
  finder(14, 0);
  finder(0, 14);
  let seed = 7;
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 21; x++) {
      const inFinder = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      if (inFinder) continue;
      seed = (seed * 1103515245 + 12345) % 2147483648;
      if (seed % 100 < 46) cells.push([x, y]);
    }
  return cells;
})();
