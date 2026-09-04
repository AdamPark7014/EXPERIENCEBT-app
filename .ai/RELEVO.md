# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-promoter-rbac

## 3 líneas
Access CONTROL = ops interno; PROMOTER = reports/metrics only. Scan auth + nav/shell + `/auth/me` permissions cerrados. Sin DNS.

## Hecho
- `POST /access/scan` → `@Permissions('ticket:scan')` (scan-auth base).
- `VENUE_STAFF_ROLES` sin PROMOTER.
- Nav/palette/middleware/PlatformShell: Escáner/ops solo ADMIN/SUPER_ADMIN/SCANNER/VENUE_MANAGER; PROMOTER → `/access/reports`.
- `/scanner` redirige si `!can('ticket:scan')`.
- `role-permissions.ts` + `GET /auth/me`/JWT con `permissions`; PROMOTER sin `ticket:scan`.
- `GET /metrics/access` y sales reports siguen para PROMOTER.
- Zones ops: `access:manage` + `access-rbac.ts` (PROMOTER read-only list).

## A medias
- CSV access analytics rico (`access-analytics-reports`).
- Merge a main cuando Adam apruebe.

## Siguiente
1. Review/merge esta rama.
2. Seguir access-* restantes.
3. Adam: MP tokens; **no DNS**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
