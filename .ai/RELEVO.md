# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main

## 3 líneas
Terror live theming (B/N/plata + surface-brand) ya en main junto a hubs/nav por superficie y chrome PLATFORM vs EVENT. Quedan muchas ramas `cursor/*` por mergear. Access control = ops interno only; promotor solo reportes. MP necesita tokens. Sin cutover DNS apex/admin/demo/panel.

## Hecho
- Tokens B/N/plata + theming terror (storefront/buyer/manager/taquilla/scanner paths); kill #ff6a13 buyer.
- Platform vs event chrome: EXPERIENCEBT hubs/plata (`admin.*`) vs Casa del Terror (`manager.terror`); leftovers TicketOS/Pumpkin quitados del shell.
- Hubs platform/organizer/taquilla + nav por superficie (`ia-panels-hubs`).
- MP checkout prep (health/gateway/UX checklist) en código — falta tokens reales.
- Domain align `.com.mx` hosts + deploy rebuild/push/recreate scripts (sin cutover DNS).

## A medias
- Por mergear (rama local, no en main aún o WIP): `platform-admin-panels` (verificar residual), `manager-ui-polish`, `nuevo-cliente-wizard`, `event-personalize`, `surface-brand-hydrate`, access-* (`access-analytics-reports`, `access-capacity-audit`, `access-devices-terminals`, `access-entry-exit-rules`, `access-live-dashboard`, `access-promoter-rbac`, `access-scan-auth`, `access-zones-crud`), `demo-access-control`, `demo-access-hub`, `scanner-terror-ux`, `scanner-zone-seed`, `taquilla-willcall-actions`, `entry-email-block`, `order-resend-edit-email`, `import-skip-elisa`.
- **Access control policy:** solo ops internos; promotor = reports-only (RBAC en ramas access-*, no relajar).
- Adam: MP tokens + webhook + smoke; recreate api cuando toque.
- Shell admin reciente (rescates WIP): `nav-config` / `use-admin-surface` / `SubdivisionHub` — revisar si falta merge limpio de paneles.

## Siguiente
1. Merges restantes `cursor/*` con cuidado (access RBAC = internal-only / promoter reports-only).
2. Adam: MP tokens + webhook + smoke; recreate api.
3. DNS cutover apex/admin/demo/panel **solo** con pedido explícito de Adam.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
