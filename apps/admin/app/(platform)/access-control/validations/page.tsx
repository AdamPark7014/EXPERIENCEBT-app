'use client';

import { PageHeader, EmptyState, Button } from '@boletera/ui';
import Link from 'next/link';

export default function AccessValidationsStubPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Validaciones"
        description="Historial de TicketScan llegará en otro turno."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access-control' },
          { label: 'Validaciones' },
        ]}
      />
      <EmptyState
        title="Validaciones en construcción"
        description="Usa el escáner en vivo o revisa dispositivos mientras llega el historial."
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
