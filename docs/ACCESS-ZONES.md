# Zonas de acceso (AccessZone)

Modelo Prisma `AccessZone` por venue: nombre, slug, capacidad y `gateLabels`
(etiquetas de puertas/gates). Los escaneos (`TicketScan.zoneId`) apuntan aquí.

## API (organizer / platform)

Auth JWT + tenant scope.

- **Lectura (GET):** roles de escáner + `@Permissions('ticket:scan')`.
  PROMOTER no lista zonas (no tiene `ticket:scan`).
- **Escritura (POST/PATCH/DELETE):** solo `ADMIN` / `SUPER_ADMIN` +
  `@Permissions('access:manage')`. PROMOTER tiene `venue:manage` pero **no**
  `access:manage` — no puede crear/editar zonas.

| Método | Ruta | Uso |
|--------|------|-----|
| GET | `/venues/:venueId/access-zones` | Listar zonas del recinto |
| POST | `/venues/:venueId/access-zones` | Crear (`name`, `capacity?`, `gateLabels?`, `slug?`) |
| GET | `/venues/:venueId/access-zones/:zoneId` | Detalle |
| PATCH | `/venues/:venueId/access-zones/:zoneId` | Editar |
| DELETE | `/venues/:venueId/access-zones/:zoneId` | Borrar |
| GET | `/access/events/:eventId/zones` | Zonas del venue del evento (contexto escáner) |

`POST /access/scan` acepta `zoneId` opcional **solo** si el venue no tiene
zonas con `capacity`. Si existe al menos una zona con aforo, el escáner ops
**debe** enviar `zoneId` (validado contra el venue del evento); si no, 400.
El aforo se calcula con `TicketScan.direction` (ENTRY−EXIT) bajo
`SELECT … FOR UPDATE` de la zona en la misma transacción que la admisión.

## Admin UI

- **Zonas** → `/access-zones` — listar / crear / editar por venue.
  Nav y middleware ocultos a PROMOTER (`audience: access_ops`).
  Formulario de mutación gated por `can('access:manage')`.
- **Escáner** → selector de evento → zona → estación (gate label cuando exista).

## Seed demo-ready

Migración: `packages/database/prisma/migrations/20260904140000_access_zone_gate_labels`.

Helpers: `packages/database/scripts/seed-lib/access-zones.ts`

| Seed | Comando | Zonas |
|------|---------|-------|
| Casa del Terror | `pnpm --filter @boletera/database prisma:seed:terror` | General (Puerta Principal / Lateral), Staff |
| Cliente demo FICTI | `pnpm --filter @boletera/database prisma:seed:demo-client` | Acreditación, VIP |
| Demo mega | `pnpm --filter @boletera/database prisma:seed` | General / VIP / Accesibilidad + gates por venue |

Tras migrar y seedear terror:

1. Login admin terror en el panel.
2. `/access-zones` → venue Casa del Terror Puebla.
3. `/scanner` → elige un turno → zona General → estación Puerta Principal → escanear.
