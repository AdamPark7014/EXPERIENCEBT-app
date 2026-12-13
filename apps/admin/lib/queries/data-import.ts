'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

/** «Importar datos» con la IA de la plataforma (API: admin/platform/clients/:orgId/imports). */

export const EXTRA_KEY_LABEL: Record<string, string> = {
  empresa: 'Empresa',
  cargo: 'Cargo',
  institucion: 'Escuela',
  carrera: 'Carrera',
  sector: 'Sector',
  productosInteres: 'Intereses',
  areaInteres: 'Área de interés',
  ciudad: 'Ciudad',
  estado: 'Estado',
  pais: 'País',
  edad: 'Edad',
  impresiones: 'Gafetes impresos',
  altaEnSitio: 'Se registró en el lugar',
  confirmado: 'Confirmado',
  otro: 'Otro dato',
};

export type ExtraColumn = { column: string; key: string; label: string };

export type RegistrationSource = {
  sheet: string;
  category: string | null;
  categoryColumn: string | null;
  idColumn: string | null;
  nameColumns: string[];
  emailColumn: string | null;
  phoneColumns: string[];
  registeredAtColumn: string | null;
  priceColumn: string | null;
  attendedAtColumn: string | null;
  extraColumns: ExtraColumn[];
};

export type ScanSource = {
  sheet: string;
  registrationIdColumn: string;
  sourceColumn: string | null;
  sourceValues: { value: string; registrationSheet: string }[];
  timeColumn: string;
  directionColumn: string | null;
  exitValues: string[];
  successColumn: string | null;
  failureValues: string[];
  zoneColumn: string | null;
  operatorColumn: string | null;
  reasonColumn: string | null;
};

export type ImportPlan = {
  summary: string;
  kind: 'registro' | 'boletos';
  utcOffsetMinutes: number;
  registrations: RegistrationSource[];
  scans: ScanSource[];
  ignored: { sheet: string; reason: string }[];
};

export type ImportPreview = {
  registrations: number;
  byCategory: { category: string; registrations: number; attended: number }[];
  attended: number;
  scans: number;
  scansUnlinked: number;
  withEmail: number;
  firstActivity: string | null;
  lastActivity: string | null;
  eventStart: string | null;
  eventEnd: string | null;
  warnings: string[];
  sample: { name: string; category: string; email: string | null; extra: Record<string, unknown> }[];
};

export type ImportSession = {
  id: string;
  eventId: string;
  files: { name: string; bytes: number; sheets: { name: string; rows: number; columns: string[] }[] }[];
  plan: ImportPlan | null;
  aiUsed: boolean;
  preview: ImportPreview | null;
  committedAt: string | null;
  event: { id: string; title: string; hasData: boolean; startsAt: string; endsAt: string | null };
};

export type ImportResult = { registrations: number; scans: number; categories: number; eventId: string };

const base = (orgId: string) => `/admin/platform/clients/${encodeURIComponent(orgId)}/imports`;
const key = (orgId: string, id: string | null) => ['data-import', orgId, id] as const;

export function useImportSession(orgId: string, id: string | null) {
  return useQuery({
    queryKey: key(orgId, id),
    enabled: !!id,
    queryFn: ({ signal }) => http<ImportSession>(`${base(orgId)}/${id}`, { signal }),
  });
}

export function useImportActions(orgId: string) {
  const qc = useQueryClient();
  const put = (s: ImportSession) => {
    qc.setQueryData(key(orgId, s.id), s);
    return s;
  };
  return {
    create: useMutation({
      mutationFn: (eventId: string) =>
        http<ImportSession>(base(orgId), { method: 'POST', body: { eventId } }).then(put),
    }),
    upload: useMutation({
      mutationFn: ({ id, file }: { id: string; file: File }) =>
        http<ImportSession>(`${base(orgId)}/${id}/files?name=${encodeURIComponent(file.name)}`, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': 'application/octet-stream' },
        }).then(put),
    }),
    analyze: useMutation({
      mutationFn: (id: string) => http<ImportSession>(`${base(orgId)}/${id}/analyze`, { method: 'POST' }).then(put),
    }),
    updatePlan: useMutation({
      mutationFn: ({ id, plan }: { id: string; plan: ImportPlan }) =>
        http<ImportSession>(`${base(orgId)}/${id}/plan`, { method: 'PUT', body: { plan } }).then(put),
    }),
    commit: useMutation({
      mutationFn: ({ id, setEventDates }: { id: string; setEventDates: boolean }) =>
        http<ImportResult>(`${base(orgId)}/${id}/commit`, { method: 'POST', body: { setEventDates } }),
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: queryKeys.events.all });
      },
    }),
  };
}
