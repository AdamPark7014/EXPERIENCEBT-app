'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SeatMapData } from '@boletera/shared';
import { http } from '@/lib/http';

export type AiStudioStatus = {
  ai: { configured: boolean; model: string; gateway: string | null };
  domains: {
    root: string;
    edgeIp: string | null;
    dnsProvider: string | null;
    routesWriter: boolean;
    registrar: string | null;
    sweepEveryMinutes: number;
  };
};

export function useAiStudioStatus() {
  return useQuery({
    queryKey: ['ai-studio', 'status'],
    queryFn: () => http<AiStudioStatus>('/ai-studio/status'),
    staleTime: 60_000,
  });
}

// ------------------------------------------------------------------ mapas

export type MapSummaryRow = {
  slug: string;
  name: string;
  kind: 'seated' | 'standing' | 'tables';
  capacity: number;
  seatsDrawn: number;
  price?: number;
};

/** Contornos que la IA leyó sobre el plano (coordenadas 0–1000 de la imagen). */
export type PlanReadOverlay = {
  stage: { x: number; y: number; width: number; height: number };
  zones: Array<{ name: string; points: [number, number][]; seated: boolean; level: number }>;
};

export type GeneratedMap = {
  mode: 'ai' | 'heuristic';
  /** plano = leído de la imagen; descripcion = del texto. */
  source?: 'plano' | 'descripcion';
  /** Lo que tardó en el servidor. */
  ms?: number;
  read?: PlanReadOverlay;
  aiError?: string;
  mapData: SeatMapData;
  summary: MapSummaryRow[];
  totalCapacity: number;
  warnings: string[];
  saved: boolean;
};

export function useGenerateMap(venueId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { prompt?: string; imageDataUrl?: string; save?: boolean }) =>
      http<GeneratedMap>(`/ai-studio/venues/${venueId}/layout/generate`, { method: 'POST', body: input }),
    onSuccess: (data) => {
      if (data.saved) void client.invalidateQueries({ queryKey: ['venues'] });
    },
  });
}

// ------------------------------------------------------------------ branding

export type BrandSuggestion = {
  displayName: string;
  wordmark: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  themeColor: string;
  heroMode: 'dark' | 'light' | 'immersive' | 'minimal';
  description: string;
  adminSubtitle: string;
  boxofficeSubtitle: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  fontFamily: string | null;
  palette: string[];
  notes: string[];
};

export function useAnalyzeBrand() {
  return useMutation({
    mutationFn: (input: { url?: string; imageDataUrl?: string; imagePalette?: string[]; nameHint?: string }) =>
      http<{
        mode: 'ai' | 'heuristic';
        aiError?: string;
        suggestion: BrandSuggestion;
        /** Recorte que la IA eligió de la imagen para la foto de perfil (fracciones: centro x/y, ancho w, alto h). */
        profileCrop?: { x: number; y: number; w: number; h: number } | null;
      }>(
        '/ai-studio/branding/analyze',
        { method: 'POST', body: input },
      ),
  });
}

// ------------------------------------------------------------------ dominios

export type DomainMode = 'indefinite' | 'event_end' | 'date';
export type DomainSurface = 'storefront' | 'boxoffice' | 'manager' | 'admin' | 'access';

export type DomainInfo = {
  organization: { id: string; name: string; slug: string };
  state: null | {
    status: 'pending_dns' | 'active' | 'removed' | 'error';
    mode: DomainMode;
    graceDays: number;
    until: string | null;
    surfaces: DomainSurface[];
    hosts: string[];
    lastError: string | null;
    activatedAt: string | null;
    removedAt: string | null;
  };
  expiresAt: string | null;
  hosts: Array<{ surface: string; host: string; ips: string[]; pointsHere: boolean }>;
  customDomainHelp: string | null;
  notes?: string[];
};

const domainKey = (orgId: string) => ['ai-studio', 'domains', orgId] as const;

export function useDomainInfo(orgId: string | null) {
  return useQuery({
    queryKey: domainKey(orgId ?? ''),
    queryFn: () => http<DomainInfo>(`/ai-studio/domains/${orgId}`),
    enabled: Boolean(orgId),
  });
}

export function useDomainActions(orgId: string) {
  const client = useQueryClient();
  const refresh = (data: DomainInfo) => client.setQueryData(domainKey(orgId), data);
  return {
    provision: useMutation({
      mutationFn: (body: { surfaces?: DomainSurface[]; mode: DomainMode; graceDays?: number; until?: string }) =>
        http<DomainInfo>(`/ai-studio/domains/${orgId}/provision`, { method: 'POST', body }),
      onSuccess: refresh,
    }),
    lifecycle: useMutation({
      mutationFn: (body: { mode: DomainMode; graceDays?: number; until?: string }) =>
        http<DomainInfo>(`/ai-studio/domains/${orgId}/lifecycle`, { method: 'PUT', body }),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: () => http<DomainInfo>(`/ai-studio/domains/${orgId}`, { method: 'DELETE' }),
      onSuccess: refresh,
    }),
    custom: useMutation({
      mutationFn: (domain: string | null) =>
        http<DomainInfo>(`/ai-studio/domains/${orgId}/custom`, { method: 'PUT', body: { domain } }),
      onSuccess: refresh,
    }),
  };
}

export type DomainCheck = {
  name: string;
  registrable: boolean;
  reason?: string;
  pricing?: { currency: string; registration_cost: string; renewal_cost: string };
  registrar?: 'godaddy' | 'cloudflare';
  agreements?: Array<{ agreementType: string; title?: string; url?: string }>;
};

export function useRegistrar() {
  return {
    check: useMutation({
      mutationFn: (domain: string) =>
        http<DomainCheck>('/ai-studio/registrar/check', { method: 'POST', body: { domain } }),
    }),
    register: useMutation({
      mutationFn: (body: { domain: string; confirmPrice: string }) =>
        http<{ domain: string; price: string; currency?: string; accepted: string }>(
          '/ai-studio/registrar/register',
          { method: 'POST', body },
        ),
    }),
  };
}
