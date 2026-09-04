# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/ticket-print-5x8

## 3 líneas
Boleto profesional **5″ ancho × 8″ alto** (retrato; "8 de largo × 5 de ancho"). PDF + Chrome print en Ajustes; marca `printHeader` B/N/plata. Térmica 80 mm aparte (también imprime NOMBRE con wrap).

## Hecho
- `TicketPdfService`: PDFKit 5×8 in; una cara/boleto; QR + nombre + slot + código + wordmark; sin naranja.
- Callers pasan tenantSlug / startsAt / endsAt / venue.
- `ticket-face-print.ts` + Ajustes preview iframe + «Imprimir / PDF 5×8».
- Thermal: `NOMBRE` + `wrapTicketLines`; reexporta helpers 5×8.
- `printReceiptFace5x8` en pos/receipt.

## A medias / falta
- Botón 5×8 en willcall/buscar (hoy Ajustes + PDF API).
- Smoke físico 5×8 / Chrome PDF en terminal real.

## Siguiente
1. Smoke Ajustes → 5×8 → Guardar PDF; `GET …/tickets.pdf`.
2. Opcional: reimpresión 5×8 desde willcall.
3. Merge a main cuando Adam lo pida (sin DNS).

## Smoke (Chrome / taquilla)
1. Taquilla → Ajustes → preview 5×8.
2. Imprimir 5×8 → papel **5×8 in**, márgenes ninguno (o Guardar PDF).
3. PDF API/correo: 1 página/boleto, QR escaneable.
4. Térmica 80 mm: prueba aparte (serial/puente).

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
