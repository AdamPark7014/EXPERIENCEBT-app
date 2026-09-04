# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-analytics-reports

## 3 líneas
Reportes descargables de escaneos (TicketScan) en CSV/XLSX bajo Control de accesos → Reportes, con filtros y nombre tenant-aware (`casa-del-terror` / `demo`). Convive con WIP paralelo de informes agregados en `/access/reports` (promotor) y métricas de asistencia ya rescatadas.

## Hecho
- API: `GET /access/reports/filters` + `GET /access/reports/scans?format=csv|xlsx` (timestamp, direction, ticket_code, buyer, zone, device, OK/DENY, reason).
- XLSX sin exceljs (`access-scan-xlsx.ts`); slugs `casa-del-terror` / `demo`.
- Admin: `/access-control/reports` (PageHeader B/N/plata, filtros, CTA Descargar) + hub `/access-control`.
- Nav: grupo Control de accesos (Escáner + Reportes); catálogo de ventas enlaza bitácora.

## A medias
- WIP paralelo en la misma rama: `/access/reports` (KPIs agregados promotor), `access-roles`, tweaks AccessPanel/AttendanceSection/scanner — no reescrito.
- Jest no instalado en este worktree; tests unitarios del export quedan en árbol para cuando haya deps.
- Merges main: platform-admin / manager-ui / nuevo-cliente / etc. siguen fuera.

## Siguiente
1. Smoke: escáner → TicketScan → Descargar CSV/XLSX en `/access-control/reports`.
2. Coordinar merge con zonas/dispositivos/validaciones + informes promotor.
3. Adam: MP / recreate api cuando toque.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
