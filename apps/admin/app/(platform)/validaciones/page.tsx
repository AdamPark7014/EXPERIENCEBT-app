'use client';

import { EmptyState, PageHeader } from '@boletera/ui';
import { ShellIcon } from '@/components/shell/icons';

/**
 * Stub: historial y reglas de validación.
 */
export default function ValidacionesPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: '40rem' }}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Validaciones"
        description="Historial de lecturas y reglas de validación. Stub listo para reportes de acceso."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access' },
          { label: 'Validaciones' },
        ]}
      />
      <EmptyState
        title="Sin validaciones registradas"
        description="Cuando el escáner esté en vivo, verás aquí el historial y las reglas aplicadas."
        visual={<ShellIcon name="check" size={28} />}
      />
    </div>
  );
}
