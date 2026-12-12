import styles from './Comparison.module.css';

/**
 * Comparativa en formato visual (12-12-2026, pedido de Adam: nada de tablas
 * de texto). Dos tarjetas frente a frente, una línea por criterio. Se conserva
 * la honestidad de la versión larga: el marketplace gana en descubrimiento y
 * en eventos chicos de una sola fecha.
 */
const ROWS = [
  { k: 'Audiencia', market: 'Es del marketplace', own: 'Es tuya' },
  { k: 'Marca', market: 'La del marketplace', own: 'La tuya, en tu dominio' },
  { k: 'Datos del comprador', market: 'Se quedan en la plataforma', own: 'Quedan en tu base' },
  { k: 'Cargos', market: 'Los define la plataforma', own: 'Los defines tú' },
  { k: 'Taquilla', market: 'Aparte, se concilia a mano', own: 'Mismo inventario, en vivo' },
  { k: 'Puerta', market: 'Lista o PDF', own: 'QR firmado y aforo en vivo' },
] as const;

export function Comparison() {
  return (
    <section className={styles.vs} aria-labelledby="comparar-titulo">
      <div className={styles.vsInner}>
        <p className={styles.vsEyebrow}>Cómo comparar</p>
        <h2 id="comparar-titulo" className={styles.vsTitle}>
          Marketplace o boletería propia
        </h2>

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
            <p className={styles.vsNote}>Gana en descubrimiento: ya trae tráfico propio.</p>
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
            <p className={styles.vsNote}>Vendes a tu público, con tu marca.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

export default Comparison;
