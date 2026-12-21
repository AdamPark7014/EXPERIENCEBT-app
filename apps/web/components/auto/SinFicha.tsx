import styles from './SinFicha.module.scss';

/** La API no contestó: el nombre del cliente y volver a intentar. Nunca la portada de otro evento (capataz §2j). */
export function SinFicha({ name }: { name: string }) {
  return (
    <main className={styles.root}>
      <h1>{name}</h1>
      <p>La página tardó en responder. Tus boletos comprados siguen disponibles en tu correo.</p>
      {/* Recarga completa a propósito: vuelve a pedir la ficha al servidor. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className={styles.cta}>
        Volver a intentar
      </a>
    </main>
  );
}
