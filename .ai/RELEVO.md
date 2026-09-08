# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** e2d1d73 — DO FICTI Accesos print verified live (+ Hetzner manager/taquilla deploy)

## 3 líneas
Hetzner: `pumpkin-admin` + `pumpkin-taquilla` rebuild/push/recreate (print UI
Imprimir prueba). Smoke hosts 200. `tools/print-bridge` sigue laptop-local.
FICTI Accesos print en DO ya verificado (`panel.` / EVENTO-ELISA) — no hace falta otro deploy DO por este turno.

## Qué dejó el turno anterior y sigue en pie

- Print-bridge QL-800 62×100 + docs (`5d0844a` / `967af68`).
- Shell GLOBAL↔EVENT, landings, workspace EN.
- Migración RBAC prod **no aplicada**.
- DO FICTI Accesos print live (`4287fc0` panel_web+accesos_api).

## Hecho en este turno

- Relevo: WIP taquilla ajustes ya en commits (`19d5a7c`); árbol limpio al cerrar.
- Deploy Hetzner `5.78.215.109:2222`: rebuild+push `pumpkin-admin:latest` (no-cache)
  + `pumpkin-taquilla:latest`; `remote-recreate.sh manager taquilla`.
- Smoke: api health, manager.terror, taquilla.terror, admin., acceso.terror, terror — **200**.
- No tocado: api/worker/web/corporate, Traefik, DNS, FICTI DO.

## A medias / siguiente

- Filtrado órdenes por `eventId`.
- Agent 6 ES→EN middleware.
- Migración RBAC prod.
- QR en etiqueta del puente aún no.
- Adam: Chrome print dialog papel «62mm Cinta continua»; rotar root DO si aún pendiente.

## No tocar

- Android / iOS.
- FICTI código (EVENTO-ELISA) salvo docs cruzados.
- Corporativo / `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.
