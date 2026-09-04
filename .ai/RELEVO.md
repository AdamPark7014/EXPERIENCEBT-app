# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main (merge cursor/nuevo-cliente-wizard)

## 3 líneas
Terror live theming (B/N/plata + surface-brand) y chrome PLATFORM vs EVENT en main. Mergeando alta operable `/clients/nuevo` + theme CRUD SUPER_ADMIN. Access = ops interno only; promotor reports-only. MP necesita tokens. Sin cutover DNS apex/admin/demo/panel.

## Hecho
- Tokens B/N/plata + theming terror; kill #ff6a13 buyer; hubs/nav por superficie; platform-admin chrome.
- `manager-ui-polish`: ProgressSteps, wizards, empty CTAs, settings hub.
- `nuevo-cliente-wizard` (este merge): `POST /admin/platform/clients` provisiona tenant + theme + owner/cajero + venue/series/slots; wizard UI; `surfaceBrandFromTheme`; opsKit DNS/CORS copy-paste (sin Traefik restart).

## A medias
- Por mergear: `event-personalize`, `surface-brand-hydrate`, access-* (`access-analytics-reports`, `access-capacity-audit`, `access-devices-terminals`, `access-entry-exit-rules`, `access-live-dashboard`, `access-promoter-rbac`, `access-scan-auth`, `access-zones-crud`), `demo-access-*`, `scanner-*`, `taquilla-willcall-actions`, `entry-email-block`, `order-resend-edit-email`, `import-skip-elisa`.
- **Access control policy:** solo ops internos; promotor = reports-only.
- Migración `tenant_theme_personalization` no aplicada en Hetzner; brand DB hydrate pendiente.
- Adam: MP tokens + webhook + smoke; recreate api cuando toque.

## Siguiente
1. Cerrar este merge; smoke SUPER_ADMIN `POST /admin/platform/clients`.
2. Merges restantes (RBAC access = internal-only).
3. Adam: MP tokens; DNS/CORS/Traefik labels solo con pedido explícito. **No** cutover apex/admin/demo/panel.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
