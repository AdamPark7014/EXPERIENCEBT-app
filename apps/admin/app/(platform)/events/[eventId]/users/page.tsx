'use client';

import Link from 'next/link';
import { Button, EmptyState, PageHeader } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';

export default function EventUsersPage() {
  const { event } = useEventWorkspace();

  return (
    <div>
      <PageHeader
        eyebrow="Usuarios"
        title={event ? `Equipo — ${event.title}` : 'Equipo del evento'}
        description="Alcance por evento y roles personalizados."
      />
      <EmptyState
        title="Gestión de usuarios por evento aún no cableada en admin web"
        description="Los endpoints /mobile/team y EventAssignment existen en API, pero no hay cliente tipado aquí para listar alcance por eventId. Usa Personal a nivel organización mientras tanto."
        illustration="inbox"
        hints={[
          'GET/POST /mobile/team',
          'PUT /mobile/team/:id/events/:eventId',
          'Permiso requerido: role:write',
        ]}
        action={
          <Link href="/staff">
            <Button type="button" variant="secondary" size="sm">
              Abrir Personal (org)
            </Button>
          </Link>
        }
      />
    </div>
  );
}
