# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/import-skip-elisa

## 3 líneas
P0: `import-legacy.ts` ya no fuerza Elisa en demos — `--skip-elisa` / `SKIP_ELISA=1`. Camino `importElisa` intacto. Main sigue con merges WIP / RELEVO conflicted del rescate.

## Hecho
- Flag `--skip-elisa` y env `SKIP_ELISA=1` en import + backfill-payload.
- Docs `docs/IMPORT-DEMO.md` actualizados (comando demo con skip).
- Worktree aislado; sin tocar EVENTO-ELISA ni DNS.

## A medias
- Merge de esta rama a main cuando Adam diga.
- En main: RELEVO conflicted del WIP platform-admin; merges pendientes (manager-ui, nuevo-cliente, personalize, hydrate, etc.).
- Adam: MP tokens + webhook + smoke; dump gafetes DO.

## Siguiente
1. Para import org demo: siempre `--skip-elisa` o `SKIP_ELISA=1`.
2. Merge `cursor/import-skip-elisa` → main.
3. No cutover DNS; no tocar EVENTO-ELISA.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
