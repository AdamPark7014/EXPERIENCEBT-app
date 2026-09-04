# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/gafete-search-print
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-gafete-search`

## 3 líneas
Ops search server-side para imprimir gafetes (ya no dump de /estadistico). Ranking: email > code > name > fuzzy. Sin cutover DNS.

## Hecho
- `GET /api/registrations/search?q=&kind=&limit=20` slim + rankeado; `GET .../:uuid/badge.pdf`.
- Migración `20260904140000_registration_search_trgm` (pg_trgm/unaccent + GIN + btree lower(nombre)/email/telefono).
- UI `/buscar-gafete` (+ `/gafetes`): debounce 200ms, AbortController, chips kind, IMPRIMIR PDF / boleto.
- Smoke `.ai/SMOKE-GAFETES-SEARCH.md`; unit tests `search.util.test.ts`.

## A medias
- Migración **no** aplicada en Hetzner/prod registro DB.
- Main puede tener marcadores WIP — no mergear a ciegas.

## Siguiente
1. Adam: `cd apps/registro-api && pnpm prisma:deploy` + smoke `.ai/SMOKE-GAFETES-SEARCH.md`.
2. Merge `cursor/gafete-search-print` cuando main esté limpio.
3. DNS apex/admin/demo/panel **solo** con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global; `git reset --hard` sin pedido de Adam
