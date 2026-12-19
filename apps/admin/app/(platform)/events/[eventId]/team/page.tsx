'use client';

import { PageHeader } from '@boletera/ui';
import { TeamAccessPanel } from '@/components/team/TeamAccessPanel';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';

export default function EventTeamPage() {
  const { eventId } = useEventWorkspace();
  return (
    <>
      <PageHeader headingLevel={2} title="Equipo y accesos" description="Estaciones y personas del evento: créelas con una frase, enciéndalas o apáguelas y vea sus contraseñas con candado." />
      <TeamAccessPanel eventId={eventId} />
    </>
  );
}
