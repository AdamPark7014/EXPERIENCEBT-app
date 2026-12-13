'use client';

import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { EventOverview } from './EventOverview';

/** Resumen del evento: el mismo bloque que ve el promotor en su inicio (EventOverview). */
export default function EventOverviewPage() {
  const { eventId } = useEventWorkspace();
  return <EventOverview eventId={eventId} />;
}
