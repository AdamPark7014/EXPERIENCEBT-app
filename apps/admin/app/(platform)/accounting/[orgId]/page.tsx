'use client';

import { useParams } from 'next/navigation';
import { LedgerView } from '../_components/LedgerView';

/** Las cuentas de un cliente, evento por evento. */
export default function ClientAccountingPage() {
  const { orgId } = useParams<{ orgId: string }>();
  return <LedgerView organizationId={orgId} />;
}
