'use client';

import { EmptyState, PageHeader } from '@boletera/ui';
import { ShellIcon } from '@/components/shell/icons';

/**
 * Stub: terminales / dispositivos de acceso.
 * Sibling `access-devices-terminals` may replace this with real list + heartbeat.
 */
export default function DispositivosPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: '40rem' }}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Dispositivos"
        description="Terminales de escaneo y heartbeat. Stub de producto — registrar dispositivos llega en el siguiente corte."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access' },
          { label: 'Dispositivos' },
        ]}
      />
      <EmptyState
        title="Registrar primer dispositivo"
        description="Aún no hay terminales vinculados a este evento. El alta y el heartbeat se conectan aquí."
        visual={<ShellIcon name="monitor" size={28} />}
      />
    </div>
  );
}
