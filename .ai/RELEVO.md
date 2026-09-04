# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/gafete-search-print

## 3 líneas
Búsqueda ops + impresión PDF de gafetes lista en esta rama. Ranking: código/folio > email > nombre > fuzzy. Main tiene WIP/conflict markers — **no mergear** hasta limpieza. Sin cutover DNS.

## Hecho
- API search + badge.pdf; migración trigram/unaccent; UI `/gafetes` (alias `/buscar-gafete`); smoke `.ai/SMOKE-GAFETES-SEARCH.md`.
- Rank util+SQL alineados a: exact code > email > name prefix > fuzzy.

## A medias
- Migración no aplicada en prod registro DB.
- Main: marcadores concurrentes pendientes (Adam).

## Siguiente
1. Adam: `apps/registro-api` → `pnpm prisma:deploy` + smoke doc.
2. Merge cuando main limpio.
3. DNS solo con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
