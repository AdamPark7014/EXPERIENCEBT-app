# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-analytics-reports

## 3 líneas
Promotor solo ve información de acceso + CSV (`/access/reports`); sin escáner/zonas/forzar entrada. Staff interno conserva `/scanner` + `/access-control`. Bitácora TicketScan export API lista.

## Hecho
- `/access/reports` (y alias `/sales/access-reports`): KPIs entradas/salidas/dentro + Descargar reporte (CSV bitácora; fallback resumen KPI).
- Nav/command palette: PROMOTER sin Escáner; ítem «Informes de acceso». Redirect PROMOTER desde `/scanner` y `/access-control*`.
- AttendanceSection / AccessPanel: empty states sin CTA de escáner para roles info-only.
- API `GET /access/reports/scans|filters` (CSV/XLSX) con roles PROMOTER lectura; POST scan sin PROMOTER.
- Hub interno `/access-control` + reportes filtrables ops.

## A medias
- Merge a main cuando Adam apruebe (coordinar siblings access-* y RBAC nav).
- Smoke visual manager.terror / demo con rol PROMOTER vs ADMIN.

## Siguiente
1. Review/merge `cursor/access-analytics-reports`.
2. Adam: MP tokens + webhook; **no DNS cutover**.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
