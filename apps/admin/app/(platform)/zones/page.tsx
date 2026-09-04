'use client';

import { EmptyState, PageHeader } from '@boletera/ui';
import { ShellIcon } from '@/components/shell/icons';

/**
 * Stub: zonas de acceso del venue.
 * Sibling agents may flesh out CRUD; hub already links here.
 */
export default function ZonesPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: '40rem' }}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Zonas"
        description="Áreas y puntos de acceso del venue. Próximamente: alta, mapa y reglas por zona."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access' },
          { label: 'Zonas' },
        ]}
      />
      <EmptyState
        title="Sin zonas todavía"
        description="Define puertas, salas o sectores para enrutar el escáner. Este panel es un stub de producto."
        visual={<ShellIcon name="mapPin" size={28} />}
      />
    </div>
  );
}
