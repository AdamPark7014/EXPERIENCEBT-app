# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — fix(print): QL-800 62mm continuous defaults

## 3 líneas
Defaults del puente local y docs pasan de die-cut 62×29 a **cinta continua
62×100 mm** (`62mm Cinta continua`). El CSS/PDF de FICTI Accesos vive en
`EVENTO-ELISA-app` (turno paralelo).

## Qué dejó el turno anterior y sigue en pie

- WIP print-bridge rescatado (`7e71acd` / `19d5a7c`).
- Shell GLOBAL↔EVENT, landings, workspace EN.
- Migración RBAC prod **no aplicada**.

## Hecho en este turno

- `tools/print-bridge`: `LABEL_HEIGHT_MM=100`, media `62mm Cinta continua`;
  match continuo en `print-label.ps1`.
- `docs/IMPRESORA-QL800.md`: media debe coincidir; Chrome pies OFF; flujo FICTI.
- `.env` local laptop actualizado (no commiteado).

## A medias / siguiente

- Filtrado órdenes por `eventId`.
- Agent 6 ES→EN middleware.
- Migración RBAC prod.
- QR en etiqueta del puente aún no.

## No tocar

- Android / iOS.
- FICTI código (está en EVENTO-ELISA) salvo docs cruzados.
- Corporativo / `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.
