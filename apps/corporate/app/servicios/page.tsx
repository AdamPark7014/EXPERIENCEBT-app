import type { Metadata } from 'next';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Servicios',
};

const SERVICES = [
  {
    title: 'Boletera digital',
    body: 'Venta en línea multi-evento: inventario, holds, pagos y entrega de boletos bajo una misma operación.',
  },
  {
    title: 'Taquilla',
    body: 'Punto de venta en puerta o venue. Misma fuente de verdad que el canal digital, flujo pensado para caja.',
  },
  {
    title: 'Manager',
    body: 'Panel del organizador: eventos, ofertas, reportes y el día a día — separado del panel de plataforma.',
  },
  {
    title: 'Plataforma',
    body: 'Capa institucional ExperienceBT para clientes, hosts y superficies. Este sitio es la cara de marca.',
  },
] as const;

export default function ServiciosPage() {
  return (
    <div className={styles.page}>
      <p className={styles.kicker}>Servicios</p>
      <h1 className={styles.title}>Capas claras</h1>
      <p className={styles.intro}>
        Cada superficie tiene un rol: venta al público, caja, organizador o
        plataforma.
      </p>
      <ul className={styles.list}>
        {SERVICES.map((service) => (
          <li key={service.title} className={styles.item}>
            <h2>{service.title}</h2>
            <p>{service.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
