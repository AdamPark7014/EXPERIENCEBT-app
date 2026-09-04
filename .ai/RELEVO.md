# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main

## 3 líneas
Terror live theming (B/N/plata + surface-brand) y chrome PLATFORM vs EVENT en main. Merges recientes: hubs, platform-admin, manager-ui-polish, nuevo-cliente-wizard (+ event-personalize WIP en árbol). Access = ops interno only; promotor reports-only. MP necesita tokens. Sin cutover DNS apex/admin/demo/panel.

## Hecho
- Tokens B/N/plata + theming terror; kill #ff6a13 buyer; hubs/nav por superficie; platform-admin chrome.
- `manager-ui-polish`: ProgressSteps, wizards, empty CTAs, settings hub.
- `nuevo-cliente-wizard`: alta operable SUPER_ADMIN + TenantTheme bridge + opsKit (sin Traefik restart).
- `.ai/RELEVO.md`: conflict markers resueltos (ya no hay `<<<<<<<` reales en el árbol).

## A medias
- Por mergear / verificar: `event-personalize`, `surface-brand-hydrate`, access-* (`access-analytics-reports`, `access-capacity-audit`, `access-devices-terminals`, `access-entry-exit-rules`, `access-live-dashboard`, `access-promoter-rbac`, `access-scan-auth`, `access-zones-crud`), `demo-access-*`, `scanner-*`, `taquilla-willcall-actions`, `entry-email-block`, `order-resend-edit-email`, `import-skip-elisa`.
- **Access control policy:** solo ops internos; promotor = reports-only.
- Adam: MP tokens + webhook + smoke; recreate api cuando toque.
- Nota: hubo carreras de merges/WIP rescue entre agentes — preferir un agente a la vez.

## Siguiente
1. Merges restantes `cursor/*` (RBAC access = internal-only).
2. Adam: MP tokens + webhook + smoke.
3. DNS apex/admin/demo/panel **solo** con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
