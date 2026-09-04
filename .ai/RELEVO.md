# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/order-resend-edit-email

## 3 líneas
Orden detail: reenviar boletos + editar correo del comprador (audit) + descargar PDF. Resend falla claro si mail no está configurado; el update de email sigue permitido. Sin WhatsApp (no existe en API).

## Hecho
- API: `PATCH /admin/orders/:id/buyer-email` (audit `ORDER_BUYER_EMAIL_UPDATED`, resend opcional).
- API: `POST /admin/orders/:id/resend-email` exige Brevo/SMTP (`MailService.isConfigured`); 503 honesto si no.
- API: `GET /admin/orders/:id/tickets.pdf` (staff download + audit).
- Admin UI: acciones «Reenviar boletos», «Editar correo» (modal confirm + auto-resend), «Descargar PDF»; botones B/N/plata en terror/platform.
- Authz: mismos roles que resend existente (ADMIN/SUPER_ADMIN/PROMOTER/VENUE_MANAGER). Taquilla no tocada.

## A medias
- Merge de esta rama → main cuando Adam apruebe.
- WhatsApp: no hay integración; no inventada.
- Por mergear en main (otros worktrees): ia-panels-hubs, platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard.
- Adam: MP tokens + webhook + smoke; configurar BREVO_API_KEY/SMTP para que el reenvío salga de verdad.

## Siguiente
1. Smoke manager.terror: orden completada → editar correo → reenviar (con/sin mail) → PDF.
2. Merge `cursor/order-resend-edit-email` → main.
3. Continuar merges UX / MP según Adam.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
