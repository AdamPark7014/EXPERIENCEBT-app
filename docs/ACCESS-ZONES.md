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
zonas con `capacity` ni restringidas. Si existe al menos una zona con aforo, el escáner ops
**debe** enviar `zoneId` (validado contra el venue del evento); si no, 400.
El aforo se calcula con `TicketScan.direction` (ENTRY−EXIT) bajo
`SELECT … FOR UPDATE` de la zona en la misma transacción que la admisión.

### Boletos de cada zona

`AccessZone.restricted` y la relación `AccessZone.offers` (migración `20270101120000_…`):

- `restricted: false` (como nace toda zona): entra cualquier boleto del evento.
- `restricted: true`: entran solo los tipos en `offerIds`. Sin ninguno, nadie entra con boleto (Staff).
- Solo se revisa al entrar; la salida se acepta por cualquier zona.
- Rechazo: 400 «Entrada denegada: el boleto «General» no entra por «Staff». Su entrada es por General.»
- Con una zona restringida o con aforo en el recinto, el escáner debe mandar `zoneId`.
- `GET /venues/:venueId/access-zones/ticket-types`: los tipos de boleto que se pueden elegir.
- Un tipo de boleto creado después no entra por las zonas restringidas hasta marcarlo ahí.

## Admin UI

- **Zonas** → `/access-zones` — listar / crear / editar por venue.
  Nav y middleware ocultos a PROMOTER (`audience: access_ops`).
  Formulario de mutación gated por `can('access:manage')`.
- **Evento → Accesos** — las mismas zonas, para el recinto del evento; por aquí las edita ExperienceBT.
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
