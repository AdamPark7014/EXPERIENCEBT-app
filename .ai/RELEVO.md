# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-scan-latency
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-access-scan-latency`

## 3 líneas
Latencia de escaneo para ops: `TicketScan.clientLatencyMs` + `serverMs`, métricas avg/p95 en live, KPI estación + dashboard. PROMOTER no ve latencia. Base = access-live-dashboard. Sin DNS.

## Hecho
- Migración aditiva `20260904140000_ticket_scan_latency` (`clientLatencyMs`, `serverMs` + índice).
- API scan: mide `serverMs`, opcional `clientLatencyMs` en body; responde `scanId`; `PATCH /access/scans/:id/latency` (ops roles, no PROMOTER).
- `GET /metrics/access/live` → `latency` (avg/p95 hoy + última hora + counts); API anula `latency` para PROMOTER.
- Scanner: media móvil últimas 20 + PATCH fire-and-forget; live `/access` KPI «Latencia media» (oculto a PROMOTER).

## A medias / falta
- Aplicar migración en Hetzner / recreate api cuando Adam coordine.
- Merge con access-live-dashboard + siblings (analytics reports CSV latency col opcional).
- Smoke PDA: escaneo → KPI estación + live avg.

## Siguiente
1. `prisma migrate deploy` + recreate api en staging.
2. Smoke manager.terror: ADMIN ve Latencia media; PROMOTER no.
3. Merge cuando Adam apruebe (coordinar con live-dashboard).

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
