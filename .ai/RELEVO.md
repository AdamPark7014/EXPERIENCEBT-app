# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/taquilla-willcall-actions

## 3 líneas
POS will-call/buscar: acciones claras Reimprimir + Reenviar por correo + Editar correo (cajero). API cashier-safe bajo `/taquilla/orders/:id/*` (espejo del enqueue de admin resend). CTAs plata vía `--accent`.

## Hecho
- API: `POST /taquilla/orders/:orderId/resend-email`, `PATCH /taquilla/orders/:orderId/buyer-email` (+ NotificationModule en POS).
- Cliente: `resendOrderEmail` / `updateBuyerEmail` (fallback admin si POS 404).
- UI: `OrderTicketActions` en `/willcall` y `/buscar`.

## A medias
- Smoke real con mail (Brevo/SMTP) + rebuild API.
- Sibling `cursor/order-resend-edit-email` sigue con UI admin/manager.

## Siguiente
1. Smoke taquilla: buscar orden → Reimprimir / Reenviar / Editar correo.
2. Merge cuando Adam apruebe (junto o tras order-resend admin).
3. No DNS / no MP cutover.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
