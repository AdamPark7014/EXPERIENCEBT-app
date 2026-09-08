'use client';

import type { ReactNode } from 'react';
import { EventWorkspaceLayout } from '@/components/event-workspace/EventWorkspaceLayout';

export default function EventIdLayout({ children }: { children: ReactNode }) {
  return <EventWorkspaceLayout>{children}</EventWorkspaceLayout>;
}
