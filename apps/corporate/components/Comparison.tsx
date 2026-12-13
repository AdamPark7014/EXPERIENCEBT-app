import styles from './Comparison.module.css';

/**
 * Comparativa en formato visual (12-12-2026, pedido de Adam: nada de tablas
 * de texto). Dos tarjetas frente a frente, una línea por criterio. Se conserva
 * la honestidad de la versión larga: el marketplace gana en descubrimiento y
 * en eventos chicos de una sola fecha.
 */
const ROWS = [
  { k: 'Audiencia', market: 'Es del marketplace', own: 'Es tuya' },
  { k: 'Marca', market: 'La del marketplace', own: 'La tuya' },
  { k: 'Taquilla', market: 'Aparte', own: 'Mismo inventario' },
  { k: 'Puerta', market: 'Lista o PDF', own: 'QR firmado' },
] as const;

export function Comparison() {
  return (
    <section className={styles.vs} aria-labelledby="comparar-titulo">
      <div className={styles.vsInner}>
        <div className={styles.vsHeadRow}>
          <div>
            <p className={styles.vsEyebrow}>Cómo comparar</p>
            <h2 id="comparar-titulo" className={styles.vsTitle}>
              Marketplace o boletería propia
            </h2>
          </div>
          <figure className={styles.vsFigure}>
            <img src="/media/casos-teatro-720.webp" srcSet="/media/casos-teatro-720.webp 720w, /media/casos-teatro-1080.webp 1080w, /media/casos-teatro-1440.webp 1440w" sizes="(min-width: 52rem) 26rem, 100vw" alt="Teatro visto desde el fondo de la sala, con el escenario iluminado" width={720} height={480} loading="lazy" decoding="async" />
          </figure>
        </div>

        <div className={styles.vsGrid}>
          <article className={styles.vsCard}>
            <h3 className={styles.vsCardTitle}>Marketplace de boletos</h3>
            <ul className={styles.vsList} role="list">
              {ROWS.map((r) => (
                <li key={r.k} className={styles.vsRow}>
                  <span className={styles.vsKey}>{r.k}</span>
                  <span className={styles.vsMarket}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M4 8h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                    {r.market}
                  </span>
                </li>
              ))}
            </ul>
          </article>

          <article className={`${styles.vsCard} ${styles.vsOwn}`}>
            <h3 className={styles.vsCardTitle}>Con ExperienceBT</h3>
            <ul className={styles.vsList} role="list">
              {ROWS.map((r) => (
                <li key={r.k} className={styles.vsRow}>
                  <span className={styles.vsKey}>{r.k}</span>
                  <span className={styles.vsYes}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    {r.own}
                  </span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}

export default Comparison;
