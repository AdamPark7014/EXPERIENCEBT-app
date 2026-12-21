'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ArteLeido, PageIssue, StorefrontEventFacts, StorefrontPage } from '@boletera/shared';
import { http } from '../http';

/** Página de venta armada por IA (13-12-2026): `/ai-studio/storefront/:orgId`. */
export type PageUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
  usd: number;
};

export type PageVersionInfo = {
  id: string;
  createdAt: string;
  by: string | null;
  kind: 'generate' | 'edit' | 'restore';
  note: string;
  usage: PageUsage | null;
  warnings: PageIssue[];
};

export type StorefrontPageInfo = {
  ai: { configured: boolean; model: string; gateway: string | null };
  previewToken: string;
  photos: Array<{ url: string; addedAt: string }>;
  assets: Record<string, string>;
  /** Portada guardada en la marca del cliente. */
  cover?: string | null;
  /** Encuadre leído por la IA o ajustado a mano, por URL de imagen. */
  arte?: Record<string, ArteLeido>;
  draft: (PageVersionInfo & { page: StorefrontPage }) | null;
  published: (PageVersionInfo & { page: StorefrontPage; publishedAt: string }) | null;
  history: PageVersionInfo[];
  job: {
    status: 'running' | 'done' | 'error';
    kind: 'generate' | 'edit';
    startedAt: string;
    finishedAt: string | null;
    error: string | null;
  } | null;
  input: { instructions: string; links: string[]; research: boolean } | null;
  facts: StorefrontEventFacts | null;
};

export const storefrontPageKey = (orgId: string) => ['ai-studio', 'storefront', orgId] as const;

export function useStorefrontPage(orgId: string) {
  return useQuery({
    queryKey: storefrontPageKey(orgId),
    queryFn: () => http<StorefrontPageInfo>(`/ai-studio/storefront/${encodeURIComponent(orgId)}`),
    enabled: Boolean(orgId),
    // Mientras la IA trabaja (1–3 min) se consulta cada 3 s.
    refetchInterval: (query) => (query.state.data?.job?.status === 'running' ? 3000 : false),
  });
}

export function useStorefrontPageActions(orgId: string) {
  const client = useQueryClient();
  const base = `/ai-studio/storefront/${encodeURIComponent(orgId)}`;
  const refresh = (data: StorefrontPageInfo) => client.setQueryData(storefrontPageKey(orgId), data);
  const post = (path: string, body?: Record<string, unknown>) =>
    http<StorefrontPageInfo>(`${base}${path}`, { method: 'POST', ...(body === undefined ? {} : { body }) });
  return {
    generate: useMutation({
      mutationFn: (body: { instructions?: string; links?: string[]; research?: boolean }) => post('/generate', body),
      onSuccess: refresh,
    }),
    edit: useMutation({
      mutationFn: (instruction: string) => post('/edit', { instruction }),
      onSuccess: refresh,
    }),
    publish: useMutation({ mutationFn: () => post('/publish'), onSuccess: refresh }),
    unpublish: useMutation({ mutationFn: () => post('/unpublish'), onSuccess: refresh }),
    restore: useMutation({ mutationFn: (versionId: string) => post('/restore', { versionId }), onSuccess: refresh }),
    addPhoto: useMutation({ mutationFn: (dataUrl: string) => post('/photos', { dataUrl }), onSuccess: refresh }),
    leerArte: useMutation({ mutationFn: () => post('/arte/leer'), onSuccess: refresh }),
    ajustarArte: useMutation({
      mutationFn: (body: { url: string; x: number; y: number; tipo: 'foto' | 'cartel' }) =>
        http<StorefrontPageInfo>(`${base}/arte`, { method: 'PUT', body }),
      onSuccess: refresh,
    }),
    removePhoto: useMutation({
      mutationFn: (index: number) => http<StorefrontPageInfo>(`${base}/photos/${index}`, { method: 'DELETE' }),
      onSuccess: refresh,
    }),
  };
}
