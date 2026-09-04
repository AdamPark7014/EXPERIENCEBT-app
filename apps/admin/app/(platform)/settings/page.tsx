'use client';

import Link from 'next/link';
import { Badge, PageHeader, StatusDot } from '@boletera/ui';
import styles from './settings.module.scss';

const CARDS = [
  {
    href: '/settings/organization',
    title: 'Organización',
    description: 'Perfil del tenant, verificación, comisión y módulos SaaS.',
    badge: 'Perfil',
    tone: 'info' as const,
  },
  {
    href: '/settings/team',
    title: 'Equipo',
    description: 'Invitaciones, roles RBAC y estado de acceso del personal.',
    badge: 'Personas',
    tone: 'success' as const,
  },
  {
    href: '/settings/branding',
    title: 'Marca',
    description: 'Color, logo, subdominio y vista previa del storefront.',
    badge: 'White-label',
    tone: 'neutral' as const,
  },
  {
    href: '/settings/payments',
    title: 'Pagos',
    description: 'Mercado Pago (Checkout Pro): token, webhook y checklist honestos.',
    badge: 'MP',
    tone: 'warning' as const,
  },
] as const;

export default function SettingsHubPage() {
  return (
    <div className={styles.hub}>
      <PageHeader
        eyebrow="Configuración"
        title="Ajustes del tenant"
        description="Subdivisiones del panel: organización, equipo, marca y pasarela de cobro."
      />

      <div className={styles.hubIntro} role="status">
        <StatusDot tone="neutral" label="Manager" />
        <p>
          Cada tarjeta abre un panel completo. La venta online de este despliegue usa Mercado Pago;
          Banorte solo aparece si el API reporta esa pasarela.
        </p>
      </div>

      <ul className={styles.hubGrid}>
        {CARDS.map((card) => (
          <li key={card.href}>
            <Link href={card.href} className={styles.hubCard}>
              <div className={styles.hubCardTop}>
                <h2>{card.title}</h2>
                <Badge tone={card.tone} variant="soft" size="sm">
                  {card.badge}
                </Badge>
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
