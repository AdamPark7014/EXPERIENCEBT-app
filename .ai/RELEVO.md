# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-entry-exit-rules

## 3 líneas
Reglas profesionales mismo QR: ENTRY solo si nunca entró o última fue EXIT; no doble entrada; EXIT habilita reingreso. Persistencia `TicketScan.direction` + `Ticket.currentlyInside` (SOLD/USED alineados). Mensajes API en español.

## Hecho
- Schema: `ScanDirection`, `TicketScan.direction`, `Ticket.currentlyInside` + migración `20260904195000_access_scan_direction_presence`.
- `access.service.ts` + `access-presence.ts`: gate ENTRY/EXIT, log con direction, errores ES (doble entrada clara).
- Tests unitarios `access-presence.unit.ts` + jest.config local.
- Sin cutover DNS.

## A medias
- Aplicar migración en entornos (deploy/migrate) cuando Adam lo pida.
- `main` tiene conflicto de marcadores en `.ai/RELEVO.md` (merge previo) — no tocado fuera de esta rama.

## Siguiente
1. Smoke scan ENTRY → ENTRY denegada → EXIT → ENTRY OK.
2. Merge a main cuando Adam apruebe (coordinar con otras ramas access-*).
3. Adam: migrate deploy en API.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
