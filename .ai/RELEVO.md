# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-promoter-rbac

## 3 líneas
Zona CONTROL = interno: mutaciones `ADMIN`/`SUPER_ADMIN` + `access:manage`. GET zones exige `ticket:scan`. Nav `/access-zones` oculta a PROMOTER. Base = merge de `access-zones-crud`.

## Hecho
- Merge `cursor/access-zones-crud` (API+UI+scanner zoneId + gateLabels).
- Permiso nuevo `access:manage` (solo ADMIN/SUPER_ADMIN) en `role-permissions.ts` / `RolesGuard`.
- `AccessZonesController`: GET → `ticket:scan`; POST/PATCH/DELETE → `access:manage`.
- Admin: nav `audience: access_ops` + middleware redirect PROMOTER; UI `can('access:manage')`.
- `GET /auth/me` devuelve `permissions` desde el mapa canónico.
- Tests unitarios `roles.guard.spec.ts` (scan + zone mutate matrix).
- Docs `ACCESS-ZONES.md` actualizados.

## A medias
- `node_modules` ausente en este worktree — jest no corrido aquí.
- Merge a main pendiente de Adam.
- Otros access-* siblings aún por mergear.

## Siguiente
1. Review/merge `cursor/access-promoter-rbac` (+ `access-scan-auth` ya incluido en la base).
2. Adam: MP tokens + webhook; **no DNS cutover**.
3. `prisma migrate deploy` de gateLabels en staging cuando toque.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
