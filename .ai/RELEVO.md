# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/scanner-terror-ux

## 3 líneas
Scanner admin profesionalizado: toggle grande ENTRADA/SALIDA, deny fuerte «Ya dentro — registra SALIDA primero», sonidos/colores ENTRY vs EXIT (plata, sin naranja), presencia DENTRO/FUERA y badges de dirección en el feed.

## Hecho
- Toggle ENTRADA|SALIDA grande en la tarjeta de estación (quitado el segmented chico del header).
- Deny loud + buzz para doble ENTRY; copy API alineado; feedback ENTRY/EXIT distintos + estado presencia.
- `RecentValidations` con badges ENTRADA/SALIDA; records llevan `direction`/`presence`/`denyKind`.
- Base previa: B/N/plata, teclado/cámara, cola offline honesta.

## A medias
- Por mergear a main: esta rama + ia-panels-hubs, platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard.
- Skip WIP: event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Smoke puerta: ENTRY OK → DENTRO; segunda ENTRY → deny loud; EXIT OK → FUERA.
2. Merge `cursor/scanner-terror-ux` tras review.
3. Merges restantes / Adam MP + recreate api.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
