# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/gafete-search-print

## 3 líneas
Búsqueda ops rápida + impresión PDF de gafetes en registro. Main tiene WIP/conflict markers de rescates — **no mergear** hasta que Adam limpie. Sin cutover DNS.

## Hecho
- `GET /api/registrations/search` rankeado (código > email > prefijo nombre > fuzzy), limit 20, `x-scan-key`.
- `GET /api/registrations/:uuid/badge.pdf` (BadgeService PDF).
- Migración `20260904140000_registration_search_trgm` (`pg_trgm` + `unaccent` + GIN).
- UI `/gafetes` B/N/plata: debounce ~180ms, teclado, skeleton, “Sin resultados”, Enter imprime.
- Helpers `lib/gafeteSearch.ts` + `lib/opsKey.ts`; alias `/buscar-gafete` → `/gafetes`.
- Smoke: `.ai/SMOKE-GAFETES-SEARCH.md`.

## A medias
- Migración **no** aplicada en Hetzner/prod hasta deploy de registro-api.
- Main: marcadores `<<<<<<<` por WIP concurrentes — limpieza pendiente (Adam).

## Siguiente
1. Adam: `cd apps/registro-api && pnpm prisma:deploy` + smoke `.ai/SMOKE-GAFETES-SEARCH.md`.
2. Merge `cursor/gafete-search-print` cuando main esté limpio.
3. DNS apex/admin/demo/panel **solo** con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global; `git reset --hard` sin pedido de Adam
