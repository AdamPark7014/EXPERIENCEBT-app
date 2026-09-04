# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/ticket-print-5x8
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-ticket-print`

## 3 líneas
Adam: “8 de largo y 5 de ancho” → **5 in × 8 in** (ancho×largo, portrait). Térmica 80 mm ESC/POS se mantiene; gafete/pase 5×8 aparte (Chrome + PDF). QR + nombre sin corte.

## Hecho
- Taquilla térmica (`ticket-print.ts`): rollo 80 mm; **NOMBRE** con `wrapTicketLines` (sin `.slice` que recorte).
- Taquilla gafete 5×8 (`ticket-face-print.ts` + CSS `@page size: 5in 8in`): QR embebido, nombre con wrap/`clamp`, B/N/plata (`printHeader`).
- `printReceipt`: USB → puente → **Chrome 5×8** → texto plano. `printReceiptFace5x8` explícito.
- Ajustes: preview iframe + “Imprimir / PDF 5×8” + smoke notes; prueba térmica aparte.
- API `TicketPdfService`: página 5×8 in, QR ~2.35", nombre legible, brand surface.
- registro-api `badge.service.ts`: gafete PDF 5×8 (360×576), nombre grande+ellipsis, QR 130.

## A medias
- Smoke print físico 5×8 (Adam: papel custom / PDF).
- Merge a main cuando Adam diga.

## Siguiente
1. Probar Ajustes → PDF 5×8 y térmica 80 mm en terminal real.
2. Merge `cursor/ticket-print-5x8` → main.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
