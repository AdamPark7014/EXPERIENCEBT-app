import type { Metadata } from 'next';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Servicios',
};

const SERVICES = [
  {
    title: 'Boletera digital multi-evento',
    body: 'Venta en línea para varios eventos y temporadas bajo una misma operación: inventario, holds, pagos y entrega de boletos.',
  },
  {
    title: 'Taquilla',
    body: 'Punto de venta en puerta o en venue. Flujo pensado para personal de caja, con la misma fuente de verdad que el canal digital.',
  },
  {
    title: 'Manager',
    body: 'Panel del organizador: eventos, ofertas, reportes y operación del día a día sin mezclarse con el panel de plataforma.',
  },
  {
    title: 'Corporativo',
    body: 'Sitio institucional, identidad de marca ExperienceBT y capa de plataforma para administrar clientes y superficies.',
  },
] as const;

export default function ServiciosPage() {
  return (
    <div className={styles.page}>
      <p className={styles.kicker}>Servicios</p>
      <h1 className={styles.title}>Qué ofrecemos</h1>
      <p className={styles.intro}>
        Capas claras. Cada superficie tiene un rol: venta al público, caja,
        organizador o plataforma.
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
