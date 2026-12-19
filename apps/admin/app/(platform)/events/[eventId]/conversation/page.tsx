'use client';

import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@boletera/ui';
import { ConversationPanel } from '@/components/conversation/ConversationPanel';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';

export default function EventConversationPage() {
  const { eventId } = useEventWorkspace();
  const hilo = useSearchParams().get('hilo');
  return (
    <>
      <PageHeader headingLevel={2} title="Conversación" description="Un solo lugar por evento. Cada quien ve solo los carriles y los hilos de su nivel." />
      <ConversationPanel eventId={eventId} initialThreadId={hilo} />
    </>
  );
}
