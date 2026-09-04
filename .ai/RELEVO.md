# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/mp-checkout-terror

## 3 líneas
Prep seguro Mercado Pago para Casa del Terror: health ya no miente Banorte, MP-only endurecido, UX/API cuando falta token, checklist Dashboard para Adam. Sin secretos en repo. Sin cutover DNS.

## Hecho
- Health `/api/v1/health`: `payments` = pasarela real (`MERCADOPAGO`) + `paymentsConfigured`.
- `isMercadoPagoOnlyMode`: `PAYMENTS_GATEWAY=mercadopago|mp`, tenant `terror`/`terror-*`/`pumpkin-zone`; Banorte solo si gateway explícito.
- MP: sandbox `sandbox_init_point`, statement default `EXPERIENCEBT`, `webhookSecretConfigured` en config pública.
- `POST /payments/intents` bloqueado bajo MP; `/payments/config/validate` valida MP; `NOT_CONFIGURED` → 400 claro en orders.
- Storefront: copy honesto sin token; checkout bloquea submit; manager credentials/health orientados a MP.
- Env stubs `.com.mx` + comentarios; `docs/CHECKLIST-VENTA-TERROR.md` con env vars + pasos Dashboard.

## A medias / falta vs pedido original
- **Adam:** `MP_ACCESS_TOKEN` + `MP_WEBHOOK_SECRET` en `/opt/experiencebt/.env` + webhook en panel MP (ver checklist).
- Smoke sandbox real tras recrear `ebt-api` (no hecho en este turno).
- Apex / `admin.` cutover — no tocar.
- Dump gafetes DO; rotar passwords seed; rebuild API limpia (overlay entrypoint).

## Siguiente
1. Adam: tokens MP (TEST- para sandbox o APP_USR- prod) + webhook URL en checklist.
2. Recreate api en Hetzner; smoke checkout sandbox + webhook + QR.
3. Rotar `admin@terror…` / `Terror.2026`.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
