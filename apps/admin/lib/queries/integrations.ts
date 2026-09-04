'use client';

/**
 * Integraciones — Mercado Pago (terror), Banorte legado, email y webhooks.
 * Los secretos nunca viajan en claro: solo flags booleans y valores enmascarados.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type BanorteIpn = {
  webhookUrl: string;
  returnUrlBase: string;
  cancelUrl: string;
  webhookSecretConfigured: boolean;
  signatureHeaders: string[];
  registerHint?: string;
};

export type BanorteValidation = {
  ready: boolean;
  demo: boolean;
  missing: string[];
  warnings: string[];
};

export type BanorteConfig = {
  gateway: string;
  demo: boolean;
  mode: 'demo' | 'live' | 'test';
  productionReady: boolean;
  methods: string[];
  settlement: string;
  buyerNote: string;
  accountClabeMasked: string | null;
  validation: BanorteValidation;
  ipn?: BanorteIpn;
};

export type BanorteValidateResult = BanorteValidation & {
  checkedAt?: string;
  gateway?: string;
  mode?: 'demo' | 'live' | 'test';
  ipn?: BanorteIpn;
};

export type IntegrationKind = 'mercadopago' | 'banorte' | 'email' | 'webhooks';

export type IntegrationHealth =
  | 'healthy'
  | 'degraded'
  | 'misconfigured'
  | 'demo'
  | 'unknown'
  | 'unavailable';

export type IntegrationCatalogItem = {
  id: IntegrationKind;
  name: string;
  category: 'payments' | 'messaging' | 'events';
  summary: string;
  docsHint: string;
  setupSteps: readonly string[];
};

/** Catálogo estático de conectores soportados / documentados. */
export const INTEGRATION_CATALOG: readonly IntegrationCatalogItem[] = [
  {
    id: 'mercadopago',
    name: 'Mercado Pago Checkout Pro',
    category: 'payments',
    summary: 'Cobro online (tarjeta, OXXO, SPEI, saldo) para Casa del Terror.',
    docsHint: 'GET /payments/config · docs/CHECKLIST-VENTA-TERROR.md',
    setupSteps: [
      'Pon MP_ACCESS_TOKEN (TEST-… sandbox o APP_USR-… prod) en /opt/experiencebt/.env.',
      'Registra el webhook en el panel MP con la URL de /payments/config → ipn.webhookUrl.',
      'Copia el secreto a MP_WEBHOOK_SECRET.',
      'Recrea ebt-api y verifica GET /api/v1/health → payments=MERCADOPAGO.',
    ],
  },
  {
    id: 'banorte',
    name: 'Banorte Payworks (legado)',
    category: 'payments',
    summary: 'No usado en terror. Solo si PAYMENTS_GATEWAY=banorte en otro tenant.',
    docsHint: 'GET /payments/config · GET /payments/config/validate',
    setupSteps: [
      'No configurar Banorte en el stack terror (PAYMENTS_GATEWAY=mercadopago).',
      'Si un tenant legado lo necesita: BANORTE_* en ese despliegue.',
    ],
  },
  {
    id: 'email',
    name: 'Email transaccional (SMTP)',
    category: 'messaging',
    summary: 'Confirmaciones, PDF de boletos, reembolsos y avisos de payout.',
    docsHint: 'Variables SMTP_* / MAIL_FROM en el worker — sin endpoint de salud público.',
    setupSteps: [
      'Define SMTP_HOST, SMTP_PORT, SMTP_USER y SMTP_PASSWORD en el servidor (valores nunca expuestos aquí).',
      'Configura MAIL_FROM con un remitente verificado.',
      'Verifica el envío reenviando el correo de una orden de prueba.',
    ],
  },
  {
    id: 'webhooks',
    name: 'Webhooks de pago',
    category: 'events',
    summary: 'Notificaciones Mercado Pago (terror) o IPN Banorte (legado).',
    docsHint: 'POST /payments/webhooks/mercadopago · secret solo como booleano configurado.',
    setupSteps: [
      'Copia la URL pública de /payments/config → ipn.webhookUrl.',
      'Regístrala en Mercado Pago → Webhooks.',
      'Confirma que MP_WEBHOOK_SECRET está marcado como configurado.',
    ],
  },
] as const;

export type WebhookHealthSnapshot = {
  banorteIpnConfigured: boolean;
  webhookSecretConfigured: boolean;
  webhookUrl: string | null;
  signatureHeaders: string[];
  mode: 'demo' | 'live' | 'test' | 'unknown';
  health: IntegrationHealth;
  checkedAt: string;
  note: string;
};

export function useIntegrationCatalog() {
  return useQuery({
    queryKey: queryKeys.integrations.catalog(),
    queryFn: async (): Promise<readonly IntegrationCatalogItem[]> => INTEGRATION_CATALOG,
    staleTime: Infinity,
  });
}

export function useBanorteConfig(enabled = true) {
  return useQuery({
    queryKey: queryKeys.integrations.banorteConfig(),
    queryFn: ({ signal }) =>
      http<BanorteConfig>('/payments/config', { signal, auth: false }),
    enabled,
    staleTime: 60_000,
  });
}

export function useValidateBanorteSetup() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => http<BanorteValidateResult>('/payments/config/validate'),
    onSuccess: (result) => {
      client.setQueryData<BanorteConfig>(queryKeys.integrations.banorteConfig(), (current) => {
        if (!current) return current;
        return {
          ...current,
          validation: {
            ready: result.ready,
            demo: result.demo,
            missing: result.missing,
            warnings: result.warnings,
          },
          ipn: result.ipn ?? current.ipn,
          productionReady: result.ready && !result.demo,
          demo: result.demo,
          mode: result.mode ?? (result.demo ? 'demo' : 'live'),
          gateway: result.gateway ?? current.gateway,
        };
      });
      void client.invalidateQueries({ queryKey: queryKeys.integrations.webhookHealth() });
    },
  });
}

export function useWebhookHealth(enabled = true) {
  const banorte = useBanorteConfig(enabled);

  return useQuery({
    queryKey: [
      ...queryKeys.integrations.webhookHealth(),
      banorte.dataUpdatedAt,
    ],
    queryFn: (): WebhookHealthSnapshot => {
      const cfg = banorte.data;
      const now = new Date().toISOString();
      if (!cfg) {
        return {
          banorteIpnConfigured: false,
          webhookSecretConfigured: false,
          webhookUrl: null,
          signatureHeaders: [],
          mode: 'unknown',
          health: 'unknown',
          checkedAt: now,
          note: 'Sin datos de /payments/config.',
        };
      }

      const isMp = cfg.gateway === 'MERCADOPAGO';
      const secretOk = Boolean(cfg.ipn?.webhookSecretConfigured);
      const url = cfg.ipn?.webhookUrl ?? null;
      let health: IntegrationHealth = 'healthy';
      if (cfg.demo) health = 'demo';
      else if (!cfg.validation.ready || (isMp && (cfg.validation.missing ?? []).includes('MP_ACCESS_TOKEN'))) {
        health = 'misconfigured';
      } else if (!secretOk || cfg.validation.warnings.length > 0) {
        health = 'degraded';
      }

      return {
        banorteIpnConfigured: !isMp && Boolean(url),
        webhookSecretConfigured: secretOk,
        webhookUrl: url,
        signatureHeaders: cfg.ipn?.signatureHeaders ?? [],
        mode: cfg.mode,
        health,
        checkedAt: now,
        note: isMp
          ? secretOk
            ? 'Webhook Mercado Pago con secreto configurado (valor no expuesto).'
            : 'Falta MP_WEBHOOK_SECRET en el servidor.'
          : cfg.demo
            ? 'Entorno demo Banorte: IPN sin liquidación real.'
            : secretOk
              ? 'IPN Banorte con secreto de firma configurado (valor no expuesto).'
              : 'Falta BANORTE_WEBHOOK_SECRET en el servidor.',
      };
    },
    enabled: enabled && !banorte.isPending && Boolean(banorte.data),
    staleTime: 30_000,
  });
}

export function classifyBanorteHealth(cfg: BanorteConfig | undefined): IntegrationHealth {
  if (!cfg) return 'unknown';
  if (cfg.gateway === 'MERCADOPAGO') {
    if ((cfg.validation.missing ?? []).includes('MP_ACCESS_TOKEN')) return 'misconfigured';
    if (cfg.productionReady && cfg.ipn?.webhookSecretConfigured) return 'healthy';
    if (!cfg.validation.ready) return 'misconfigured';
    if (cfg.mode === 'test' || cfg.validation.warnings.length > 0 || !cfg.ipn?.webhookSecretConfigured) {
      return 'degraded';
    }
    return 'healthy';
  }
  if (cfg.demo) return 'demo';
  if (cfg.productionReady && cfg.ipn?.webhookSecretConfigured) return 'healthy';
  if (!cfg.validation.ready) return 'misconfigured';
  if (cfg.validation.warnings.length > 0 || !cfg.ipn?.webhookSecretConfigured) {
    return 'degraded';
  }
  return 'healthy';
}

/** Email: no hay endpoint de salud; estado honesto. */
export function emailIntegrationHealth(): IntegrationHealth {
  return 'unknown';
}
