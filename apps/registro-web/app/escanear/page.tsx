'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ScannerPanel,
  type ScanFiltro,
} from '@/components/scanner/ScannerPanel';

function parseFiltro(raw: string | null): ScanFiltro {
  const v = (raw ?? 'TODOS').trim().toUpperCase();
  if (v === 'ALUMNO' || v === 'EMPRESARIO' || v === 'ELISA_CARRILLO') return v;
  return 'TODOS';
}

function EscanearInner() {
  const params = useSearchParams();
  const initialFiltro = parseFiltro(
    params.get('filtro') ?? params.get('tipo_filtro'),
  );

  return (
    <ScannerPanel title="Control de acceso" initialFiltro={initialFiltro} />
  );
}

export default function EscanearPage() {
  return (
    <Suspense
      fallback={<ScannerPanel title="Control de acceso" initialFiltro="TODOS" />}
    >
      <EscanearInner />
    </Suspense>
  );
}
