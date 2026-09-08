# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (cerrar) — print-bridge PNG + Accesos QL docs

## 3 líneas
print-bridge acepta **PNG** en `/print-label` (media 62mm continua). FICTI Accesos
usa ese camino para evitar el remap Chrome→29×90. Docs QL-800 actualizados.

## Qué dejó el turno anterior y sigue en pie

- WIP print-bridge / shell GLOBAL↔EVENT / landings.
- Migración RBAC prod **no aplicada**.
- FICTI DO Accesos redeployed este turno (repo ELISA).

## Hecho en este turno

- `tools/print-bridge`: `pngBase64` → temp PNG → GDI full-bleed + media continua.
- `docs/IMPRESORA-QL800.md`: flujo Accesos A (agente) / B (Chrome) + preferencias Windows.

## A medias / siguiente

- Filtrado órdenes por `eventId`.
- Agent 6 ES→EN middleware.
- Migración RBAC prod.
- QR en etiqueta texto del puente (Accesos ya manda PNG con QR).
- Adam: rotar password root DO.

## No tocar

- Android / iOS.
- Corporativo / `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.
- No escribir password DO en repo.
