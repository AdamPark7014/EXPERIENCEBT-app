# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main

## 3 líneas
Merges fuertes del pedido Adam en main (MP + panels + wizard + personalize + hydrate + access-zones). Quedan otras ramas `cursor/access-*` / demo / scanner no pedidas ahora. Adam: MP + smoke.

## Hecho
- Pedido mergeado: `mp-checkout-terror`, `buyer-terror-ff6a13`, `deploy-build-iter`, `ia-panels-hubs`, `platform-admin-panels`, `manager-ui-polish`, `nuevo-cliente-wizard`, `event-personalize`, `surface-brand-hydrate`.
- Prefs: B/N/plata `experiencebt`, PLATFORM_NAV vs MANAGER_NAV, wizard provisioning, access-control richer.
- Hosts `.com.mx` + admin-preview; **sin** cutover DNS apex/admin/demo/panel.

## A medias
- Adam: `MP_ACCESS_TOKEN` + webhook + smoke checkout terror.
- Otras ramas `cursor/*` access/demo/scanner siguen sin mergear (no pedidas en este turno).
- Rebuild/recreate api cuando Adam diga.

## Siguiente
1. Adam MP + smoke.
2. Decidir si seguir con `cursor/access-*` restantes o recreate.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME

