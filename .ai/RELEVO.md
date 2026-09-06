# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main
- **HEAD:** 851f1c1

## 3 líneas
Campaign JSONB lookup + TicketScan.idempotencyKey @unique en main (`851f1c1`).
Hetzner: migrate `20260906120000_ticket_scan_idempotency_key` aplicada; **api** rebuild+recreate OK; health 200; columna+unique index vivos.
demo/panel DO y FICTI sin tocar.

## Hecho
- `campaign-execution.service.ts`: lookup JSONB `array_contains` / `$queryRaw` loyalty (sin full Event scan)
- `TicketScan.idempotencyKey` String? @unique + migración + `access.service.ts` (solo success guarda key)
- Commit `851f1c1` + sync `/opt/experiencebt/src` + `prisma migrate deploy` + rebuild `pumpkin-api` + `remote-recreate.sh api`
- Smoke: `GET /api/v1/health` 200; `\d TicketScan` muestra `idempotencyKey` + `TicketScan_idempotencyKey_key`

## A medias
- Quitar `ignoreBuildErrors` cuando se limpie deuda TS admin
- Worker/taquilla no rebuild este turno
- `paymentsConfigured: false` en health (MP token VPS — preexistente)

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo / corporate. en SAN ACME sin A DNS
