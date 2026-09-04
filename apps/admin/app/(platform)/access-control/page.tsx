'use client';

import Link from 'next/link';
import { PageHeader } from '@boletera/ui';
import { ShellIcon, type IconName } from '@/components/shell/icons';
import styles from './access-hub.module.scss';

type HubCard = {
  id: string;
  href: string;
  label: string;
  blurb: string;
  icon: IconName;
  stub?: boolean;
};

const CARDS: readonly HubCard[] = [
  {
    id: 'scanner',
    href: '/scanner',
    label: 'Escáner',
    blurb: 'Check-in en puerta y centro de mando de accesos.',
    icon: 'scanner',
  },
  {
    id: 'devices',
    href: '/access-control/devices',
    label: 'Dispositivos',
    blurb: 'Terminales POS y escáneres: registro stub y latido.',
    icon: 'monitor',
  },
  {
    id: 'zones',
    href: '/access-control/zones',
    label: 'Zonas',
    blurb: 'Puertas y AccessZone del venue (próximo).',
    icon: 'mapPin',
    stub: true,
  },
  {
    id: 'validations',
    href: '/access-control/validations',
    label: 'Validaciones',
    blurb: 'Historial de TicketScan y rechazos (próximo).',
    icon: 'check',
    stub: true,
  },
];

export default function AccessControlHubPage() {
  return (
    <div className={styles.wrap}>
      <PageHeader
        eyebrow="Panel"
        title="Control de accesos"
        description="Escáner, dispositivos, zonas y validaciones del evento."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos' },
        ]}
      />

      <ul className={styles.grid} aria-label="Módulos de control de accesos">
        {CARDS.map((card) => (
          <li key={card.id}>
            <Link
              href={card.href}
              className={`${styles.card}${card.stub ? ` ${styles.stub}` : ''}`}
            >
              <span className={styles.cardIcon} aria-hidden="true">
                <ShellIcon name={card.icon} size={20} />
              </span>
              <span className={styles.cardBody}>
                <strong>{card.label}</strong>
                <span>{card.blurb}</span>
              </span>
              <span className={styles.cardChevron} aria-hidden="true">
                <ShellIcon name="chevronRight" size={16} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
