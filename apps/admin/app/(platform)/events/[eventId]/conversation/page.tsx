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
      <PageHeader bordered={false} headingLevel={2} title="Mensajes" description="Un solo lugar por evento. Cada quien ve solo los carriles y los hilos de su nivel." />
      <ConversationPanel eventId={eventId} initialThreadId={hilo} />
    </>
  );
}
