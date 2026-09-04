# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-scan-auth

## 3 líneas
P0 access audit: hierarchy de RolesGuard dejaba escanear a PROMOTER/ARTIST (rank ≥ SCANNER). Scan ahora exige `@Permissions('ticket:scan')`; TAQUILLA gana ese permiso. Sin cutover DNS.

## Hecho
- `POST /access/scan`: `@Permissions('ticket:scan')` + comentario; roles list se mantiene.
- `roles.guard`: TAQUILLA incluye `ticket:scan` (antes el comentario evitaba el permiso).
- Tests unitarios `roles.guard.spec.ts` (scan matrix + hierarchy roles-only intacta).

## A medias
- Merge a main cuando Adam apruebe.
- Otros findings del access audit (si los hay) en ramas paralelas access-*.

## Siguiente
1. Review/merge `cursor/access-scan-auth`.
2. Continuar merges platform-admin / manager-ui / etc. en main.
3. Adam: MP tokens + webhook; **no DNS cutover**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
