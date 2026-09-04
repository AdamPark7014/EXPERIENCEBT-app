# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-promoter-rbac (worktree EXPERIENCEBT-app-access-promoter-rbac)

## 3 líneas
Nav/shell por rol en manager (terror + demo): ops internos (ADMIN/SUPER_ADMIN/SCANNER) ven Control de accesos (escáner + zonas); PROMOTER solo Informes de acceso. Redirect `/scanner`|/access-zones → `/access/reports` + toast. Base merge access-zones-crud. Sin DNS cutover.

## Hecho
- Merge `cursor/access-zones-crud` como base (CRUD zonas + scanner zoneId).
- `nav-config`: grupo Access con audience `access_ops` / `access_reports`; helpers de rol.
- Sidebar + command palette filtran por rol; PROMOTER no ve Escáner/Zonas.
- `PlatformShell` + middleware (cookie JWT best-effort) redirigen PROMOTER → `/access/reports` con toast/`?notice=`.
- Stub `/access/reports`; hub `/access` solo ops.

## A medias
- KPIs/CSV reales: sibling analytics/reports.
- API deny PROMOTER en mutaciones access: sibling RBAC (archivos API sin tocar en este commit).
- Merge a main cuando Adam apruebe.

## Siguiente
1. Smoke PROMOTER en manager.terror / manager.demo → Informes; ADMIN/SCANNER → Control de accesos.
2. Empalmar informes live + API guards.
3. Adam: MP tokens; **no DNS cutover**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
