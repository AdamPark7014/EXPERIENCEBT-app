import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Servicios',
  description:
    'Boletera digital, taquilla, acceso y paneles de operación para productores y venues. Capas claras bajo ExperienceBT.',
};

const SERVICES = [
  {
    title: 'Boletera digital',
    body: 'Venta en línea multi-evento: inventario, holds, pagos y entrega de boletos bajo una misma operación. Cada storefront puede llevar la identidad del evento sin fragmentar el stock.',
  },
  {
    title: 'Taquilla',
    body: 'Punto de venta en puerta o venue. Misma fuente de verdad que el canal digital, flujo pensado para caja: rapidez, cortes y reportes alineados al día del evento.',
  },
  {
    title: 'Acceso',
    body: 'Validación en puerta con trazabilidad. Escaneos, capacidad y control operativo para que el aforo no dependa de improvisación ni de hojas sueltas.',
  },
  {
    title: 'Manager',
    body: 'Panel del organizador: eventos, ofertas, reportes y el día a día — separado del panel de plataforma. Pensado para quien opera, no para quien administra la infraestructura.',
  },
  {
    title: 'Plataforma',
    body: 'Capa institucional ExperienceBT: clientes, hosts y superficies. Este sitio es la cara de marca; la operación vive en las capas anteriores.',
  },
] as const;

export default function ServiciosPage() {
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <p className={styles.kicker}>Servicios</p>
        <h1 className={styles.title}>Capas claras para operar</h1>
        <p className={styles.lead}>
          Cada superficie tiene un rol concreto: venta al público, caja, acceso,
          organizador o plataforma. Sin mezclar vitrina con operación.
        </p>
      </header>

      <ol className={styles.list}>
        {SERVICES.map((service, index) => (
          <li key={service.title} className={styles.item}>
            <span className={styles.index} aria-hidden>
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className={styles.itemCopy}>
              <h2>{service.title}</h2>
              <p>{service.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className={styles.cta}>
        <div className={styles.ctaCopy}>
          <h2 className={styles.ctaTitle}>Siguiente paso</h2>
          <p className={styles.ctaBody}>
            ¿Evaluando un venue, un festival o una temporada? Contanos el caso y
            te respondemos desde la operación.
          </p>
        </div>
        <Link className={styles.ctaLink} href="/contacto">
          Ir a contacto
        </Link>
      </div>
    </div>
  );
}
