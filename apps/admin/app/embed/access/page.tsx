'use client';

import Link from 'next/link';
import { isPromoterRole } from '@/components/shell/nav-config';
import { useSession } from '@/lib/use-session';
import styles from '../embed.module.scss';

/**
 * Embed hub for Flask panel.experiencebt.com.mx iframe (same-origin /embed/*).
 * Tenant: panel. → demo via parseExperienceHost (nginx sets X-EBT-Public-Host).
 * Terror ops stay on manager.terror (not this iframe).
 */
const MODULES = [
  {
    href: '/scanner?embed=1',
    title: 'Escáner de entradas y salidas',
    hint: 'Validación en puerta · ops internas',
    opsOnly: true,
  },
  {
    href: '/scanner/mobile?embed=1',
    title: 'Escáner móvil / PDA',
    hint: 'Misma sesión, UI compacta',
    opsOnly: true,
  },
  {
    href: '/access-zones?embed=1',
    title: 'Zonas y aforo',
    hint: 'Capacidad, latencia, reentrada',
    opsOnly: true,
  },
  {
    href: '/access/reports?embed=1',
    title: 'Informes de acceso',
    hint: 'Export / KPI · ADMIN y PROMOTER',
    opsOnly: false,
  },
] as const;

export default function EmbedAccessHubPage() {
  const { role } = useSession();
  const promoter = isPromoterRole(role);
  const visible = MODULES.filter((m) => !m.opsOnly || !promoter);

  return (
    <div className={styles.hub}>
      <p className={styles.lead}>
        <strong>Control de accesos FICTI</strong> (tenant demo). Embebido desde
        panel.experiencebt — no es el stack terror.
      </p>
      <div className={styles.grid}>
        {visible.map((m) => (
          <Link key={m.href} href={m.href} className={styles.card}>
            <p className={styles.cardTitle}>{m.title}</p>
            <p className={styles.cardHint}>{m.hint}</p>
          </Link>
        ))}
      </div>
      <p className={styles.foot}>
        Login Nest: admin@demo.experiencebt.com.mx (ops) o promotor@demo… (informes).
        Misma origen que panel (/embed/…) — sin subdominio manager.demo.
      </p>
    </div>
  );
}
