# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-promoter-rbac

## 3 líneas
Merge de `access-zones-crud` en curso + RBAC: zona CONTROL interno (no PROMOTER). GET zones con `ticket:scan`. Nav `/access-zones` oculta a PROMOTER.

## Hecho
- Merge `cursor/access-zones-crud` (API+UI+scanner zoneId + gateLabels).
- (pendiente en este turno) `access:manage` + hide nav PROMOTER.

## A medias
- Terminar permisos mutaciones + nav/middleware PROMOTER.
- Stash WIP nav audience por restaurar.

## Siguiente
1. Completar RBAC zonas + commit.
2. Merge a main cuando Adam apruebe.
3. Adam: MP tokens; **no DNS cutover**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
