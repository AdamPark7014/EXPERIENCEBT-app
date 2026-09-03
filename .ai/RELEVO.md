# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Oleada completa: builds verdes, tenant smoke local OK, storefront terror sin Pumpkin, dump-DO/MP/env listos, Hetzner `/opt/experiencebt` preparado sin `up`. Falta llave DO, imágenes Docker y ACME staging antes del deploy real.

## Hecho en este turno
- Builds: shared, api, web, admin, taquilla, worker PASS
- Smoke Host: terror/taquilla/demo 200; admin 404 (`docs/SMOKE-LOCAL.md`)
- Storefront: `resolveEventConfig` para terror
- `deploy/experiencebt.env.example`, `CHECKLIST-VENTA-TERROR.md`
- `scripts/dump-gafetes-do.ps1`, `docs/DUMP-DO.md`, gitignore `.env` locales
- Hetzner: `/opt/experiencebt` + scripts; sin imágenes pumpkin; Traefik prod sin tocar

## A medias — CUIDADO
- Worktree enorme sin commit. No cutover DNS. No LE staging aún en traefik-main.
- Sin imágenes en VPS (~29G libres) — build en laptop luego load.
- Dump gafetes necesita llave DO (no la de Hetzner).

## Siguiente paso
1. Llave DO → `dump-gafetes-do.ps1`
2. Build imágenes → scp/load → `.env` → ACME staging → `remote-up.sh`
3. Fase 9 cutover apex — solo con orden explícita

## No tocar
- `_brand_from_flask/`, docker-compose.yml registro, volúmenes DO, demo/panel live, EVENTO-ELISA-app, A records apex/admin
