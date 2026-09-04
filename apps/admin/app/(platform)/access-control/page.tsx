'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { NAV_GROUPS, navGroupsForSurface } from '@/components/shell/nav-config';
import { useAccessDevices, useAccessMetrics, useAccessScans, useAccessZones } from '@/lib/queries';
import { isAccessOpsRole, isPromoterRole } from '@/lib/access-ops';
import { useSession } from '@/lib/use-session';
import { useAdminSurface } from '@/lib/use-admin-surface';
import { buildScannerRange } from '../scanner/range';
import styles from './access-control.module.scss';

const GROUP = NAV_GROUPS.find((g) => g.id === 'access-control')!;

export default function AccessControlHubPage() {
  const router = useRouter();
  const { organizationId, role, status } = useSession();
  const { navSurface } = useAdminSurface();
  const ops = isAccessOpsRole(role);
  const promoter = isPromoterRole(role);

  const range = buildScannerRange('today');
  const metrics = useAccessMetrics({
    organizationId: organizationId ?? undefined,
    from: range.from,
    to: range.to,
  });
  const zones = useAccessZones();
  const scans = useAccessScans({ limit: 20 });
  const devices = useAccessDevices();

  useEffect(() => {
    if (status === 'authenticated' && promoter) {
      router.replace('/access-control/reports');
    }
  }, [promoter, router, status]);

  const filteredGroup =
    navGroupsForSurface(navSurface, role).find((g) => g.id === 'access-control') ?? GROUP;

  if (status === 'loading' || promoter) return null;

  if (!ops) {
    return (
      <div className={styles.page}>
        <p className={styles.note}>
          El control de puerta es operación interna.{' '}
          <Link href="/access-control/reports">Ver reportes de acceso →</Link>
        </p>
      </div>
    );
  }

  const checkedIn = metrics.data?.ticketsCheckedIn ?? null;
  const zoneCount = zones.data?.zones.length ?? 0;
  const recent = scans.data?.scans.length ?? 0;
  const deviceCount = devices.data?.devices.length ?? 0;
  const rejected = (scans.data?.scans ?? []).filter((s) => !s.success).length;

  return (
    <div className={styles.page}>
      <SubdivisionHub group={filteredGroup} />

      <section className={styles.kpiStrip} aria-label="Pulso de accesos hoy">
        <Kpi label="Check-ins hoy" value={checkedIn == null ? '—' : String(checkedIn)} />
        <Kpi label="Zonas" value={String(zoneCount)} />
        <Kpi label="Validaciones (muestra)" value={String(recent)} />
        <Kpi label="Rechazos (muestra)" value={String(rejected)} />
        <Kpi label="Terminales POS" value={String(deviceCount)} />
      </section>

      <div className={styles.grid2}>
        <QuickCard
          title="Abrir escáner en vivo"
          body="Cámara, modo entrada/salida y cola offline. Es la estación de puerta."
          href="/scanner"
          cta="Ir al escáner"
        />
        <QuickCard
          title={zoneCount === 0 ? 'Crear primera zona' : 'Gestionar zonas'}
          body={
            zoneCount === 0
              ? 'Sin AccessZone el tráfico aparece como “Sin zona”. Define puertas del venue.'
              : `${zoneCount} zona(s) activas en tus venues.`
          }
          href="/access-control/zones"
          cta={zoneCount === 0 ? 'Crear zona' : 'Ver zonas'}
        />
        <QuickCard
          title="Bitácora de validación"
          body="TicketScan real: aprobados, rechazos y dirección ENTRY/EXIT cuando aplica."
          href="/access-control/validations"
          cta="Ver validaciones"
        />
        <QuickCard
          title="Dispositivos"
          body="POS reales + empty state honesto para estaciones de escáner (aún sin modelo)."
          href="/access-control/devices"
          cta="Ver dispositivos"
        />
        <QuickCard
          title="Reportes de acceso"
          body="KPIs de asistencia y descarga CSV para el organizador."
          href="/access-control/reports"
          cta="Ver reportes"
        />
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.deviceRow}>
      <div className={styles.deviceMeta}>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function QuickCard({
  title,
  body,
  href,
  cta,
}: {
  title: string;
  body: string;
  href: string;
  cta: string;
}) {
  return (
    <Link
      href={href}
      className={styles.deviceRow}
      style={{ flexDirection: 'column', alignItems: 'stretch' }}
    >
      <div className={styles.deviceMeta}>
        <strong>{title}</strong>
        <span>{body}</span>
      </div>
      <span className={styles.note}>{cta} →</span>
    </Link>
  );
}
