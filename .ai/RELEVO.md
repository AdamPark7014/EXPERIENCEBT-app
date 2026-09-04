# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-live-dashboard

## 3 líneas
Live ops de acceso para manager (demo + terror): dentro ahora, entradas/salidas/reingresos hoy, tasa de rechazo, por zona y feed de escaneos. API `GET /metrics/access/live` + UI `/access` B/N/plata.

## Hecho
- Contrato `AccessLiveOpsMetrics` en shared.
- `MetricsService.getAccessLiveOps` + controller `access/live` (TTL ~12s).
- Hook `useAccessLiveOps` (poll 15s) y nav **Acceso en vivo**.
- Página ops noir/plata con empty states y filtro por evento.

## A medias
- Direction sigue en `TicketScan.reason` (ENTRY/EXIT); columna dedicada si el sibling de reglas la agrega.
- RELEVO.md en main seguía con conflict markers de platform-admin — no resueltos ahí; este archivo es de la rama.

## Siguiente
1. Smoke en `manager.terror` / demo: `/access` con y sin escaneos.
2. Merge a main cuando Adam apruebe (coordinar con access-entry-exit / analytics).
3. No DNS cutover.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
