'use client';

import Link from 'next/link';
import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { NAV_GROUPS } from '@/components/shell/nav-config';
import { useAccessDevices, useAccessMetrics, useAccessScans, useAccessZones } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import { buildScannerRange } from '../scanner/range';
import styles from './access-control.module.scss';

const GROUP = NAV_GROUPS.find((g) => g.id === 'access-control')!;

export default function AccessControlHubPage() {
  const { organizationId } = useSession();
  const range = buildScannerRange('today');
  const metrics = useAccessMetrics({
    organizationId: organizationId ?? undefined,
    from: range.from,
    to: range.to,
  });
  const zones = useAccessZones();
  const scans = useAccessScans({ limit: 20 });
  const devices = useAccessDevices();

  const checkedIn = metrics.data?.ticketsCheckedIn ?? null;
  const zoneCount = zones.data?.zones.length ?? 0;
  const recent = scans.data?.scans.length ?? 0;
  const deviceCount = devices.data?.devices.length ?? 0;
  const rejected = (scans.data?.scans ?? []).filter((s) => !s.success).length;

  return (
    <div className={styles.page}>
      <SubdivisionHub group={GROUP} />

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
