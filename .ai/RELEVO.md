# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/ticket-print-5x8 (worktree `EXPERIENCEBT-app-ticket-print`)

## 3 líneas
Boleto profesional rediseñado a **5″ ancho × 8″ alto** (retrato). PDF email/download + vista previa/impresión Chrome en taquilla Ajustes. Marca vía `surface-brand.printHeader` (terror B/N/plata); térmica 80 mm intacta.

## Hecho
- `TicketPdfService`: `@page`/PDFKit size 5×8 in; una cara por boleto; QR grande, nombre prominente, slot/hora, código, wordmark; chrome negro/plata.
- Callers (`orders.service` / `notification.processor`) pasan tenantSlug, startsAt/endsAt, venue.
- Taquilla `ticket-face-print.ts`: HTML + `@page size: 5in 8in`; `printReceiptFace5x8`.
- Ajustes: preview iframe + «Imprimir / PDF 5×8 (Chrome)»; smoke notes en UI.
- Thermal ESC/POS (`ticket-print.ts`) documentado como path separado (rollo 80 mm).

## A medias / falta
- Botón 5×8 en willcall/buscar (hoy solo Ajustes + API PDF).
- Smoke real en impresora física 5×8 / Chrome PDF.
- Merges pendientes en main (nuevo-cliente, personalize, hydrate) — no tocados aquí.

## Siguiente
1. Smoke: taquilla Ajustes → Imprimir 5×8 → Guardar PDF; buyer `orders/{id}/tickets.pdf`.
2. Opcional: reimpresión 5×8 desde willcall.
3. Adam: merges WIP / MP según RELEVO main.

## Smoke (Chrome / taquilla)
1. Taquilla → Ajustes → vista previa 5×8 (iframe).
2. «Imprimir / PDF 5×8 (Chrome)» → Destino impresora o Guardar como PDF → tamaño **5 × 8 in**, márgenes ninguno.
3. PDF correo/API: una página 5×8 por boleto; escanea QR; nombre legible.
4. Térmica: prueba 80 mm aparte (serial/puente); no usa stock 5×8.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
