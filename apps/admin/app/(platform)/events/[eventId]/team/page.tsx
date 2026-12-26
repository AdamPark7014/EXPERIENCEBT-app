'use client';

import { PageHeader } from '@boletera/ui';
import { TeamAccessPanel } from '@/components/team/TeamAccessPanel';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';

export default function EventTeamPage() {
  const { eventId } = useEventWorkspace();
  return (
    <>
      <PageHeader bordered={false} headingLevel={2} title="Equipo y accesos" description="Las estaciones y las personas del evento: créalas con una frase, enciéndelas o apágalas y consulta sus contraseñas con candado." />
      <TeamAccessPanel eventId={eventId} />
    </>
  );
}
