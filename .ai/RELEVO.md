# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main (merge mp-checkout-terror)

## 3 líneas
Merge MP prep terror en main: health/gateway/UX + checklist Dashboard. Statement tenant-aware (CASA DEL TERROR) se conserva. Siguen ramas clean-ahead por integrar.

## Hecho
- Merge `cursor/mp-checkout-terror`: health MERCADOPAGO, isMercadoPagoOnlyMode, intents bloqueados, validate MP, copy storefront sin token, env stubs .com.mx, checklist Dashboard.
- Conflictos: config.ts → `defaultStatementDescriptor()` (HEAD); checklist/env → contenido MP branch + comentarios preview/corporate HEAD.
- Merges previos en main: design-tokens, manager/taquilla terror, buyer-p0, storefront-terror-ux, domain-align.

## A medias
- Ramas por mergear (si clean): deploy-build-iter, ia-panels-hubs, platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard, buyer-terror-ff6a13, feat/corporate-landing.
- Skip WIP: event-personalize, surface-brand-hydrate.
- **Adam:** `MP_ACCESS_TOKEN` + `MP_WEBHOOK_SECRET` en VPS + webhook panel (checklist). Smoke sandbox post-recreate api.

## Siguiente
1. Seguir merges clean-ahead en main.
2. Adam: tokens MP + recreate api + smoke.
3. Rotar passwords seed terror.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
