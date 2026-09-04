# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/scanner-zone-seed
- **Worktree:** `EXPERIENCEBT-app-scanner-zone`

## 3 líneas
P0 acceso: el scanner ahora elige zona y manda `zoneId` en `/access/scan`; seed demo crea AccessZones General/VIP; AccessPointsPanel marca “Con datos” solo con tráfico de zona nombrada. Sin cutover DNS.

## Hecho
- `scanBody(raw, direction, zoneId?)` + persistencia/cola offline de zona.
- Picker de zona en toolbar del scanner (`useEventAccessZones` → `GET /access/events/:eventId/zones`).
- Thin list en `AccessController`/`AccessService.listZonesForEvent` (compatible con payload del sibling CRUD).
- `seed-demo-client.ts`: upsert General + VIP en venue `demo-puebla`.
- `AccessPointsPanel`: prioriza filas con zona real (filtra “Sin zona” cuando hay nombres).

## A medias / coordinación
- Sibling `cursor/access-zones-crud` (worktree `…-access-zones`): CRUD + `gateLabels` + mismo GET. Al mergear: quedarse con AccessZonesController del sibling y quitar el thin GET de AccessController si hay ruta duplicada.
- No tocar seed.ts marketplace ni DNS panel./demo./admin./apex.

## Siguiente
1. Re-seed demo-client en entorno donde falten zonas; smoke scanner con evento + zona → métricas trafficByAccessPoint.
2. Merge coordinado con access-zones-crud.
3. Adam: sin cutover DNS.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
