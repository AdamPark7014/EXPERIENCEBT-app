'use client';

import Link from 'next/link';
import { Button, EmptyState, PageHeader } from '@boletera/ui';

export default function EventUsuariosPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Usuarios"
        title="Equipo del evento"
        description="Alcance por evento y roles personalizados."
      />
      <EmptyState
        title="Conectando gestión de usuarios por evento…"
        description="Los endpoints /mobile/team y asignaciones EventAssignment existen en API, pero el admin web aún no tiene un cliente tipado para listar alcance por eventId. Mientras tanto usa Personal a nivel organización."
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
