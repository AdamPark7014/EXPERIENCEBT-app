'use client';

import { useSearchParams } from 'next/navigation';
import { ConversationPanel } from '@/components/conversation/ConversationPanel';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';

export default function EventConversationPage() {
  const { eventId } = useEventWorkspace();
  const hilo = useSearchParams().get('hilo');
  return <ConversationPanel eventId={eventId} initialThreadId={hilo} />;
}
