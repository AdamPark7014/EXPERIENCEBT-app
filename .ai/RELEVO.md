# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main

## 3 líneas
Cierre de fixes sin commitear: campaign JSONB lookup (sin full Event scan) + TicketScan.idempotencyKey @unique.
Commit local listo; en Hetzner hace falta `prisma migrate deploy` + rebuild/recreate **api** para que la columna/índice y el código vivan juntos.
demo/panel DO y FICTI sin tocar.

## Hecho
- `campaign-execution.service.ts`: lookup por `metadata` JSONB `array_contains` / `$queryRaw` loyalty (ya no `findMany` de todos los Event)
- `TicketScan.idempotencyKey` String? @unique + migración `20260906120000_ticket_scan_idempotency_key`
- `access.service.ts`: replay vía `ticketScan.findUnique({ idempotencyKey })`; solo scans exitosos guardan la key
- Cliente Prisma regenerado alineado al schema

## A medias
- Deploy Hetzner: migrate + rebuild **api** (este turno lo intenta tras el commit)
- Quitar `ignoreBuildErrors` cuando se limpie deuda TS admin
- Worker/taquilla no rebuild este turno

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo / corporate. en SAN ACME sin A DNS
