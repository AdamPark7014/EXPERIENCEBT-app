import { Suspense } from 'react';
import { LedgerView } from './_components/LedgerView';

export default function AccountingPage() {
  return (
    <Suspense>
      <LedgerView />
    </Suspense>
  );
}
