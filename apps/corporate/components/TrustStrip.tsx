import styles from './TrustStrip.module.css';

/**
 * Franja bajo el carrusel: cuatro hechos verificables de la plataforma. Sin
 * cifras ni logos de clientes: solo lo que el sistema hace hoy.
 */
const ITEMS = [
  { title: 'Un solo inventario', text: 'Sitio, taquilla y puerta sobre el mismo stock.' },
  { title: 'QR firmado', text: 'Cada boleto entra una sola vez.' },
  { title: 'Tu dominio, tu marca', text: 'La tienda vive en tu dirección web.' },
  { title: 'Cortes al día', text: 'Ventas, caja y escaneos en tiempo real.' },
] as const;

export function TrustStrip() {
  return (
    <section className={styles.strip} aria-label="Lo que incluye la plataforma">
      <ul className={styles.list} role="list">
        {ITEMS.map((item) => (
          <li className={styles.item} key={item.title}>
            <span className={styles.dot} aria-hidden />
            <div>
              <p className={styles.title}>{item.title}</p>
              <p className={styles.text}>{item.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
