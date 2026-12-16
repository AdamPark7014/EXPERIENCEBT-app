'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';

/** Conversación por evento con carriles (ver `apps/api/src/modules/conversations`). */
export type ConversationLaneId = 'INTERNAL' | 'TABLE' | 'FIELD' | 'PUBLIC';

export type ConversationThreadRow = {
  id: string;
  title: string;
  kind: 'TOPIC' | 'STATION' | 'BROADCAST' | 'CASE';
  /** «Lo ven: …»: quién lee este hilo. */
  audience: string;
  canWrite: boolean;
  closed: boolean;
  unread: number;
  lastMessageAt: string | null;
};

export type ConversationLane = {
  id: ConversationLaneId;
  label: string;
  canCreateTopic: boolean;
  unread: number;
  threads: ConversationThreadRow[];
};

export type ConversationOverview = {
  event: { id: string; title: string };
  level: 'ebt' | 'direccion' | 'supervision' | 'campo';
  levelLabel: string;
  canWriteInternalNote: boolean;
  lanes: ConversationLane[];
};

export type ConversationMessage = {
  id: string;
  body: string;
  internalNote: boolean;
  authorKind: 'USER' | 'AI' | 'SYSTEM';
  authorName: string;
  authorLevel: string;
  mine: boolean;
  createdAt: string;
};

export type ConversationThreadDetail = {
  thread: {
    id: string;
    title: string;
    lane: ConversationLaneId;
    laneLabel: string;
    kind: ConversationThreadRow['kind'];
    audience: string;
    canWrite: boolean;
    canWriteInternalNote: boolean;
    closed: boolean;
  };
  messages: ConversationMessage[];
};

const keys = {
  overview: (eventId: string) => ['conversation', eventId] as const,
  thread: (eventId: string, threadId: string) => ['conversation', eventId, 'thread', threadId] as const,
};

const base = (eventId: string) => `/events/${eventId}/conversation`;

export function useConversation(eventId: string) {
  return useQuery({
    queryKey: keys.overview(eventId),
    queryFn: ({ signal }) => http<ConversationOverview>(base(eventId), { signal }),
    enabled: Boolean(eventId),
    // Sin tiempo real todavía: los pendientes se ponen al día solos.
    refetchInterval: 15_000,
  });
}

export function useConversationThread(eventId: string, threadId: string | null) {
  return useQuery({
    queryKey: keys.thread(eventId, threadId ?? ''),
    queryFn: ({ signal }) => http<ConversationThreadDetail>(`${base(eventId)}/threads/${threadId}/messages`, { signal }),
    enabled: Boolean(eventId && threadId),
    refetchInterval: 6_000,
  });
}

export function usePostConversationMessage(eventId: string, threadId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; internalNote: boolean }) =>
      http<ConversationMessage>(`${base(eventId)}/threads/${threadId}/messages`, { method: 'POST', body: input }),
    onSuccess: (message) => {
      if (!threadId) return;
      queryClient.setQueryData<ConversationThreadDetail>(keys.thread(eventId, threadId), (old) =>
        old && !old.messages.some((m) => m.id === message.id) ? { ...old, messages: [...old.messages, message] } : old,
      );
      void queryClient.invalidateQueries({ queryKey: keys.overview(eventId) });
    },
  });
}

export function useCreateConversationTopic(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { lane: 'INTERNAL' | 'TABLE'; title: string }) =>
      http<{ id: string; title: string; lane: ConversationLaneId; existed: boolean }>(`${base(eventId)}/threads`, { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.overview(eventId) }),
  });
}
