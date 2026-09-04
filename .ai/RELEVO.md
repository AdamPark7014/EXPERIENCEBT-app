# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-promoter-rbac

## 3 líneas
Access CONTROL = ops interno; PROMOTER = reports/metrics only. Leaks de audit cerrados (scan auth, QR staff, nav/scanner, `/auth/me` permissions). Sin DNS.

## Hecho
- `POST /access/scan` → `@Permissions('ticket:scan')` (base `69b7ce9`).
- `VENUE_STAFF_ROLES` sin PROMOTER (no mint QR ajeno).
- Nav/palette/middleware/PlatformShell: Escáner/ops solo roles con scan (`ACCESS_OPS_ROLES`); PROMOTER → `/access/reports` (métricas `GET /metrics/access`).
- `/scanner` redirige si `!can('ticket:scan')`.
- `/auth/me` + JWT llevan `permissions` (`role-permissions.ts`); PROMOTER sin `ticket:scan` / `access:manage`.
- Sales reports + `GET /metrics/access` siguen para PROMOTER.
- Zones merge + `access:manage` ADMIN-only mutations; PROMOTER no opera puerta.

## A medias
- CSV access analytics rico (`access-analytics-reports`).
- Merge a main cuando Adam apruebe.
- Terminals CRUD → `access-devices-terminals` (no en esta rama).

## Siguiente
1. Review/merge `cursor/access-promoter-rbac`.
2. Seguir access-* restantes.
3. Adam: MP tokens; **no DNS**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
