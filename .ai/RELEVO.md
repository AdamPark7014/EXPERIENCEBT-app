# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-capacity-audit

## 3 líneas
Capacidad de zona en ENTRY, trail de auditoría de accesos (quién escaneó / overrides / zonas) y SOP corto en `docs/ACCESS-CONTROL.md`. Base: tip de main con WIP rescates.

## Hecho
- `AccessService.assertZoneCapacity`: si `AccessZone.capacity` existe, niega ENTRY cuando occupancy (ENTRY−EXIT exitosos) ≥ cupo; mensaje ES.
- Auditoría admin: chips Accesos/Escaneos/Reenvíos/Zonas, columna detalle, actor resuelto vía team, labels de scan/override/zona; API audit incluye `ipAddress`.
- `docs/ACCESS-CONTROL.md` — entrada / salida / reentrada / bloqueo correo + override.

## A medias
- Merge a main cuando Adam coordine con siblings (`access-rules`, `entry-email-block`, `access-zones`).
- Occupancy usa `TicketScan.reason` ENTRY/EXIT (sin columna `direction` aún en este tip).

## Siguiente
1. Smoke: zona con capacity=1, dos ENTRY → segundo denegado; EXIT libera.
2. Abrir `/audit` → chip Escaneos / Reenvíos.
3. Merge tras email-block confirme nombre de acción override.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
