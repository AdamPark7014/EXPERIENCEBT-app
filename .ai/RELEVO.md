# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-promoter-rbac
- **Worktree:** `EXPERIENCEBT-app-access-promoter-rbac`

## 3 líneas
Access CONTROL (scan / zones / devices) solo personal interno. PROMOTER en manager.terror y manager.demo: Informes de acceso + metrics/export; API niega gate ops. Coordinado con `ticket:scan` (access-scan-auth). Sin cutover DNS.

## Hecho
- Nav + middleware + shell: PROMOTER → `/access/reports`; ops ven Escáner / Zonas / Dispositivos.
- `access-rbac.ts`: `ACCESS_SCAN_ROLES` + `ACCESS_OPERATE_ROLES` + `ACCESS_READ_ROLES`.
- Permiso `access:manage` solo ADMIN/SUPER_ADMIN; PROMOTER sin `ticket:scan` ni `access:manage`.
- `POST /access/scan` → scan roles + `ticket:scan`.
- Zones: GET lista con `ticket:scan` (PROMOTER no); CRUD con `access:manage`.
- `GET/POST /admin/terminals` + heartbeat: list read OK para PROMOTER; register/heartbeat ops-only.
- `/auth/me` + JWT incluyen `permissions` para `can('access:manage'|'ticket:scan')`.
- Copy «Operación de acceso · personal interno» en escáner/zonas.
- Commits: `a52fb07` nav, `364215f` zones RBAC, `1e01118` permissions JWT, `f82e3e1` terminals.

## A medias
- UI completa dispositivos/validaciones: stubs en nav; feature UI en ramas access-devices / demo-access-*.
- entry-email-block: sticky block en ENTRY del scan (mismo gate).
- Jest RolesGuard: config local; correr con deps del monorepo.

## Siguiente
1. Review/merge `cursor/access-promoter-rbac` (+ access-scan-auth).
2. Parallel access-*: importar `ACCESS_*_ROLES` / `access:manage`.
3. Adam: MP tokens; **no DNS cutover**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
