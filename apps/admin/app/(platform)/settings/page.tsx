'use client';

import Link from 'next/link';
import { PageHeader } from '@boletera/ui';
import styles from './settings.module.scss';

const CARDS = [
  {
    href: '/settings/organization',
    title: 'Organización',
    description: 'Datos de la empresa, verificación y comisión.',
  },
  {
    href: '/settings/team',
    title: 'Equipo',
    description: 'Invitaciones, permisos y acceso del personal.',
  },
  {
    href: '/settings/branding',
    title: 'Marca',
    description: 'Color, logo, dirección de venta y vista previa.',
  },
  {
    href: '/settings/payments',
    title: 'Pagos',
    description: 'Cómo se cobran tus boletos en línea.',
  },
] as const;

export default function SettingsHubPage() {
  return (
    <div className={styles.hub}>
      <PageHeader
        title="Configuración"
        description="Organización, equipo, marca y cobros."
      />

      <ul className={styles.hubGrid}>
        {CARDS.map((card) => (
          <li key={card.href}>
            <Link href={card.href} className={styles.hubCard}>
              <div className={styles.hubCardTop}>
                <h2>{card.title}</h2>
              </div>
              <p>{card.description}</p>
              <span className={styles.hubCardCta}>Abrir →</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
