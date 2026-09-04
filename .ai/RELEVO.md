# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-zones-crud

## 3 líneas
AccessZone CRUD listo: API por venue + UI admin + escáner con zoneId/gates. Schema `gateLabels` + seeds terror/demo. Pendiente merge a main.

## Hecho
- Prisma: `AccessZone.gateLabels` + `updatedAt` (migración `20260904140000_access_zone_gate_labels`).
- API: CRUD `/venues/:venueId/access-zones` + `/access/events/:eventId/zones` (authz `event:read` / `venue:manage`).
- Admin: página `/access-zones`; escáner elige zona + gate label → `zoneId` en scan.
- Seeds: helper `seed-lib/access-zones.ts` en terror + demo-client; docs `ACCESS-ZONES.md`.

## A medias
- Por mergear a main: esta rama + ia-panels / platform-admin / manager-ui / nuevo-cliente.
- Skip WIP: event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke; aplicar migración en staging.

## Siguiente
1. Merge `cursor/access-zones-crud` a main.
2. `prisma migrate deploy` + seed terror/demo-client según tenant.
3. Merges restantes / Adam MP.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
