# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/ticket-print-5x8
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-ticket-print`

## 3 líneas
Stock print **5×8 in** (`size: [360, 576]`): gafete PDF + SVG preview en registro-api, y boleto one-ticket-per-page (ya en rama). Chrome B/N/plata; nombre grande con ellipsis; QR ~130 pt.

## Hecho
- `apps/registro-api/src/badges/badge.service.ts`: cara 5×8, nombre 26 pt truncado, QR 130 centrado, brand/folio secundarios, sin cartel que clippe.
- Boletos: `ticket-pdf.service.ts` + Chrome `ticket-face-print.ts` (commit previo en esta rama).
- Thermal Epson 80 mm sigue aparte.

## A medias
- Smoke print real en impresora 5×8 (Adam).
- Merge a main cuando Adam diga.

## Siguiente
1. Probar PDF gafete + boleto en stock físico.
2. Merge `cursor/ticket-print-5x8` → main.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
