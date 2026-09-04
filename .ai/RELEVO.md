# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-promoter-rbac

## 3 líneas
Zona CONTROL interno: mutaciones `ADMIN`/`SUPER_ADMIN` + `access:manage`. GET zones = `ticket:scan` (PROMOTER no lista). Nav `/access-zones` oculta a PROMOTER. Base merge `access-zones-crud`.

## Hecho
- Merge `cursor/access-zones-crud` + nav ops (`a52fb07`).
- Permiso `access:manage` solo ADMIN/SUPER_ADMIN (`role-permissions.ts` / RolesGuard).
- `AccessZonesController`: GET → `ticket:scan`; POST/PATCH/DELETE → `access:manage`.
- UI `/access-zones`: `can('access:manage')`; middleware/nav `access_ops` (PROMOTER → `/access/reports`).
- `/auth/me` + login/JWT incluyen `permissions`.
- `VENUE_STAFF_ROLES` sin PROMOTER; docs `ACCESS-ZONES.md`.
- Commits: `364215f`, `1e01118` (+ nav `a52fb07`).

## A medias
- WIP rescatado en commit reciente: endpoints `admin/terminals` incompletos (otro agente concurrente; importaba `ACCESS_READ_ROLES` que ya no existe en esta rama).
- Jest no corrido (sin `node_modules` en worktree).
- Merge a main pendiente.

## Siguiente
1. Review/merge `cursor/access-promoter-rbac`.
2. Si hace falta terminals CRUD → rama `access-devices-terminals`, no pisar esta.
3. Adam: MP tokens; **no DNS cutover**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
