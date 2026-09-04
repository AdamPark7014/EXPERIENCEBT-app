'use client';

import { PageHeader, EmptyState, Button } from '@boletera/ui';
import Link from 'next/link';

export default function AccessZonesStubPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Zonas"
        description="CRUD de AccessZone llegará en otro turno."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access-control' },
          { label: 'Zonas' },
        ]}
      />
      <EmptyState
        title="Zonas en construcción"
        description="El modelo AccessZone ya existe en Prisma. El panel de dispositivos está listo."
        illustration="inbox"
        action={
          <Link href="/access-control/devices">
            <Button type="button">Ir a dispositivos</Button>
          </Link>
        }
      />
    </div>
  );
}
