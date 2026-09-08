# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (cerrar) — QL-800 force 62mm continuous + Accesos no Chrome fallback

## 3 líneas
Adam veía job **«Accesos · FICTI» 29×90** = Chrome `window.print()` (SPA title),
no el puente. Windows default estaba en die-cut 29×90; GDI paper se llama **62mm**.
Puente ahora fuerza `ExperienceBT-QL-62x100` + paper `62mm`; Accesos sin fallback.

## Qué dejó el turno anterior y sigue en pie

- WIP print-bridge / shell GLOBAL↔EVENT / landings.
- Migración RBAC prod **no aplicada**.
- FICTI Accesos redeployed (ELISA) con JS `index-DUx04nJC.js`.

## Hecho en este turno

- Windows one-time: `Set-PrintConfiguration -PrintTicketXml` → **CustomMediaSize259**
  (`ContinuousLengthTape`). Script: `tools/print-bridge/set-ql-media.ps1`.
- `print-label.ps1`: match GDI `62mm` (no solo «Cinta continua»), job name fijo,
  `-RequireMediaMatch`, log paper used.
- `server.mjs`: CORS panel/localhost, JSON error claro, documentName forzado.
- Smoke local: `POST /test` → paper=`62mm`, job=`ExperienceBT-QL-62x100`.
- Accesos (ELISA): QL verde primario; Chrome demoted + warning; alert on QL fail;
  **nunca** `window.print()` fallback desde QL. Deploy DO live.

## A medias / siguiente

- Filtrado órdenes por `eventId`.
- Agent 6 ES→EN middleware.
- Migración RBAC prod.
- Adam: rotar password root DO.
- Hard-refresh Accesos y usar **solo** el botón verde QL.

## No tocar

- Android / iOS.
- Corporativo / `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.
- No escribir password DO en repo.
