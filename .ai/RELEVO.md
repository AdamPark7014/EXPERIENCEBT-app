# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/demo-access-control

## 3 líneas
Access CONTROL = ops interno only. PROMOTER en manager.demo/terror solo reportes/KPIs CSV; nav oculta escáner/zonas/dispositivos/live. Mutaciones API exigen `ticket:scan` (hierarchy no over-grant). Coordina con demo-access-hub + access-promoter-rbac / access-scan-auth.

## Hecho
- Nav `accessAudience` ops|reports; PROMOTER hub → `/access-control/reports`.
- Página reportes + CSV KPIs; `RequireAccessOps` en scanner/zones/traffic/validations/devices.
- API: POST scan/zones + GET devices con `@Permissions('ticket:scan')`; PROMOTER fuera de VENUE_STAFF_ROLES; TAQUILLA gana `ticket:scan`; spec RolesGuard.

## A medias
- Merge a main junto con access-* / demo-access-hub (alineados a reports-only).
- `/auth/me` permissions array sigue pendiente (sibling promoter-leak).

## Siguiente
1. Review/merge `cursor/demo-access-control` tras alinear demo-access-hub.
2. No cutover DNS apex/admin/demo/panel.
3. Adam: MP tokens cuando toque.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
