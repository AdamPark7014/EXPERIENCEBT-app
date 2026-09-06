# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main

## 3 líneas
Sprint P0 Agent E: compose sin hosts ACME-burn; CORS limpio (sin manager.demo/corporate NXDOMAIN); subtítulos chrome distintos admin.terror vs manager.terror; sync compose → VPS ambas rutas.

## Hecho
- `deploy/experiencebt-platform.yml`: CORS sin ghosts; Traefik ya sin manager.demo / corporate. SAN
- `surface-brand`: `adminSubtitleForSurface` — event_admin «Ops boletera del evento», event_manager preset, event_access «Control de accesos»
- Admin `useSurfaceBrand` overlay Host surface subtitle
- Docs MAPA + deploy README (CORS / chrome copy)
- scp compose → `/opt/experiencebt/experiencebt-platform.yml` + `src/deploy/…`; recreate api

## A medias
- Subtítulos brand en live requieren rebuild admin (parent hace rebuild imágenes)
- pnpm-lock local roto para builds Docker en laptop (VPS lockfile OK)

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo Traefik ni corporate. en SAN sin A DNS (quema ACME)
