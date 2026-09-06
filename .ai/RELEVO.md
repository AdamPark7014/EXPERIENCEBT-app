# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main

## 3 líneas
Fase 9 enrutación boletera: apex/www → corporate; admin. → platform; admin.terror + acceso.terror + manager.terror en Hetzner.
demo/panel siguen en DO (FICTI). Host-routing: event_admin / event_access.

## Hecho
- `parseExperienceHost`: `admin.{slug}` → event_admin; `acceso.{slug}` → event_access
- Admin surfaces + nav ACCESS_NAV_GROUPS; middleware acceso → /access
- Compose Traefik + CORS; rebuild on-server admin/api/corporate; recreate live
- Docs MAPA-PANELES / deploy README / PLATAFORMA fase 9

## A medias
- Nada crítico. pnpm-lock local roto para builds Docker en laptop (VPS lockfile OK).

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo Traefik sin A DNS (quema ACME)
