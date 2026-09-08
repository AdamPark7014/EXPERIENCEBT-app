# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** 5d0844a — fix(print): QL-800 62mm continuous defaults

## 3 líneas
Puente local QL-800 ya en **62×100 mm**. FICTI Accesos en DO también live
(`4287fc0` / `panel_web`+`accesos_api` recreados). Adam imprime en panel con
papel «62mm Cinta continua» y debe rotar root DO.

## Qué dejó el turno anterior y sigue en pie

- WIP print-bridge rescatado (`7e71acd` / `19d5a7c`).
- Shell GLOBAL↔EVENT, landings, workspace EN.
- Migración RBAC prod **no aplicada**.

## Hecho en este turno

- Deploy verificación DO FICTI (`147.182.128.128`, `/opt/EVENTOS-app`): CSS/PDF
  62×100 confirmado en contenedores; smoke panel OK.
- Print-bridge EXPERIENCEBT ya en 62×100 (turno previo `5d0844a`).

## A medias / siguiente

- Filtrado órdenes por `eventId`.
- Agent 6 ES→EN middleware.
- Migración RBAC prod.
- QR en etiqueta del puente aún no.
- Adam: Chrome print dialog + rotar password root DO.

## No tocar

- Android / iOS.
- FICTI código (EVENTO-ELISA) salvo docs cruzados.
- Corporativo / `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.
