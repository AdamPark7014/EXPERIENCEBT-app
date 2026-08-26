'use client';

import { useParams } from 'next/navigation';
import { ScannerPanel } from '@/components/scanner/ScannerPanel';

export default function ValidarUuidPage() {
  const params = useParams();
  const uuid = typeof params?.uuid === 'string' ? params.uuid : '';

  return (
    <ScannerPanel
      title="Validar boleto"
      initialCode={uuid || undefined}
      autoResetMs={0}
    />
  );
}
