'use client';

import { useParams } from 'next/navigation';
import { LedgerView } from '../../_components/LedgerView';

/** Las cuentas de un evento dentro de su cliente. */
export default function EventAccountingPage() {
  const { orgId, eventId } = useParams<{ orgId: string; eventId: string }>();
  return <LedgerView organizationId={orgId} eventId={eventId} />;
}
