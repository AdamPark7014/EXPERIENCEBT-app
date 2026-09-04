# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-devices-terminals

## 3 líneas
Panel Dispositivos/Terminales bajo Control de accesos: lista PosTerminal, registro stub + latido (lastSyncAt), hub + nav. Prisma: PosTerminal (no Device/Scanner models). Listo para merge tras demo-access-hub / zones.

## Hecho
- API `GET/POST /admin/terminals` + `POST /admin/terminals/:id/heartbeat`.
- UI `/access-control/devices` B/N/plata, empty “Registrar primer dispositivo”.
- Hub `/access-control` con link a Dispositivos; nav grupo Control de accesos (demo+terror managers).
- Stubs ligeros zonas/validaciones para no 404 el hub.

## A medias
- Sibling: demo-access-hub, access-zones-crud, access-analytics — pueden enriquecer hub/zonas.
- Merges pendientes en main (ia-panels, platform-admin, etc.).

## Siguiente
1. Merge esta rama tras hub demo si hace falta resolver nav.
2. Adam: smoke manager.demo / manager.terror → Control de accesos → Dispositivos.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
