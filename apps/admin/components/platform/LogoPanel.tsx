'use client';

import type { PapelesDeColor, RecetaLogo } from '@boletera/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { logoCompletoDataUrl } from '@/components/ai-studio/image-tools';
import { mismoLogo, SelectorLogo } from '@/components/ai-studio/SelectorLogo';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';

type Logotipos = { actual: RecetaLogo | null; propuestas: RecetaLogo[]; papeles: PapelesDeColor };

/** Logotipo de un cliente que ya existe: cambiar entre tres armados o subir el suyo. */
export function LogoPanel({ orgId, logoUrl }: { orgId: string; logoUrl: string | null }) {
  const toast = useToast();
  const client = useQueryClient();
  const base = `/admin/platform/clients/${encodeURIComponent(orgId)}`;
  const clave = [...queryKeys.platformClients.all, 'logotipo', orgId];
  const logos = useQuery({ queryKey: clave, queryFn: ({ signal }) => http<Logotipos>(`${base}/logotipo`, { signal }) });
  const guardar = useMutation({
    mutationFn: async (x: RecetaLogo | File) =>
      x instanceof File
        ? http(`${base}/assets`, { method: 'POST', body: { kind: 'logo', dataUrl: await logoCompletoDataUrl(x) } })
        : http(`${base}/logotipo`, { method: 'PUT', body: { receta: x } }),
    onSuccess: () => toast.success('Logotipo guardado. La tienda lo enseña en menos de un minuto.'),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'No se pudo guardar el logotipo.'),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.platformClients.all }),
  });
  if (logos.isError && !logos.data) return <QueryError error={logos.error} onRetry={() => void logos.refetch()} />;
  if (!logos.data) return <p role="status">Preparando logotipos…</p>;
  const { actual, propuestas, papeles } = logos.data;
  // El que ya usa siempre está a la vista, aunque las propuestas hayan cambiado con los colores; si es una de ellas, no se mueve de lugar.
  const opciones = !actual || propuestas.some((p) => mismoLogo(p, actual)) ? propuestas : [actual, ...propuestas].slice(0, 3);
  return (
    <SelectorLogo
      opciones={opciones}
      papeles={papeles}
      elegida={actual}
      subido={actual ? null : logoUrl}
      ocupado={guardar.isPending}
      onElegir={(r) => guardar.mutate(r)}
      onSubir={(f) => guardar.mutate(f)}
    />
  );
}
