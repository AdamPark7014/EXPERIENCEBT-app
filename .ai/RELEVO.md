# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-analytics-reports
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-access-analytics`

## 3 líneas
Reportes admin: asistencia in/out + zonas + CSV tenant-aware (`terror-acceso-30d.csv`). Página `/reports/egress` cableada. Empty states → Abrir escáner. Main sigue con merges pendientes aparte.

## Hecho
- API `GET /metrics/access`: `entries` / `exits` / `currentlyInside`; tráfico por zona con entradas+salidas (`TicketScan.reason` ENTRY|EXIT; legacy null→ENTRY).
- Admin reports: catálogo, `AttendanceSection`, export CSV por `data-brand`, empty → `/scanner`.
- `/reports/egress` overview + CSV `{slug}-egress-overview-YYYY-MM-DD.csv`.
- Event hub `AccessPanel` + scanner KPI «Entradas».

## A medias
- Por mergear a main: ia-panels-hubs, platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard, **access-analytics-reports**.
- Skip WIP: event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merge `cursor/access-analytics-reports` a main cuando toque.
2. Merges restantes de paneles.
3. Adam MP + recreate api.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
