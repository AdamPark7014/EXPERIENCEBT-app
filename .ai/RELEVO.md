# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/scanner-terror-ux

## 3 líneas
Scanner admin: B/N/plata en success/deny/cola (terror+demo), modos teclado/USB vs cámara, feed de validaciones recientes, banners offline/degradado honestos. Sin DNS.

## Hecho
- `apps/admin/.../scanner`: remap SCSS terror/experiencebt (sin naranja), `RecentValidations`, `CameraScanner` con SegmentedControl teclado|cámara, copy cola «sin confirmar».
- Ya en main: design-tokens, manager/taquilla/buyer/storefront terror, MP checkout, deploy-iter, domain-align.

## A medias
- Por mergear a main: esta rama + ia-panels-hubs, platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard.
- Skip WIP: event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merge `cursor/scanner-terror-ux` tras review.
2. Merges restantes / Adam MP + recreate api.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
