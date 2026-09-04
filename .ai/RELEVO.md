# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/manager-ui-polish

## 3 líneas
IA/UX polish: headers estándar, empty states con siguiente acción, wizard numerado (crear evento / horario / cobrar) y CTAs plata/negro en manager + taquilla + path de compra. Worktree aislado; WIP settings/hubs previo quedó en commits de rescate.

## Hecho
- `@boletera/ui` → `ProgressSteps` + export.
- Manager: `/events/nuevo` wizard 3 pasos (API `createScheduledEvent`); CTA “Crear evento” ya no era no-op.
- ScheduleTab: pasos Ventanas → Fases → Listo.
- Canales: `PageHeader` estándar (ya no header ad-hoc); accent indigo → token plata.
- Reportes: empty states con descripción + CTA (ampliar rango / actualizar).
- Taquilla home: header “Inicio · turno”; sección “Cobrar y operar”; empty board con CTA.
- Taquilla venta: PosShell con description + flow steps 1/2/3; CTA Cobrar vía `--accent`; loadError sin naranja hardcode.
- Storefront `/boletos`: `PurchaseSteps`; remapeo terror plata en boletos/TicketPicker/CartBar.

## A medias / falta
- Apex corporativo / `admin.` plataforma / MP / dump DO / rotar seed (sin cambio).
- Hubs IA (`ia-panels` worktree) y settings hub (rescates en esta rama) no mergeados a main.
- Deploy de estas imágenes no corrido en este turno.

## Siguiente
1. Smoke local/manager: `/events/nuevo` → hub schedule; canales header; reportes vacíos.
2. Smoke taquilla: home → venta con pasos; Cobrar plata en `data-brand=terror`.
3. Smoke web terror: `/boletos` steps + CTA plata.
4. Cuando Adam pida: merge a main + rebuild admin/taquilla/web.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
