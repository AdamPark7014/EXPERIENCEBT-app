# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/entry-email-integrate
- **Worktree:** EXPERIENCEBT-app-entry-email-integrate

## 3 líneas
Tip `d55e389` listo para sole merger: ENTRY sticky `emailDeliveryBlocked` + `markEmailDeliveryBlockedAfterEntry`; EXIT no limpia; resend admin/taquilla gated; `force` solo ADMIN/SUPER_ADMIN. Sin merge a main desde este turno.

## Hecho
- Base: `cursor/access-entry-exit-rules` + cherry-pick email-block (conflictos resueltos) → commit `d55e389`.
- `admitTicket`: ticket flag sticky + `markEmailDeliveryBlockedAfterEntry` (order flag + rotate `ticketsEmailToken`).
- EXIT: no toca `emailDeliveryBlocked`.
- Admin resend + updateBuyerEmail gated; force + audit `ORDER_EMAIL_FORCE_RESENT` solo ADMIN/SUPER_ADMIN.
- Taquilla resend/PATCH buyer-email: 403 si blocked, sin force de cajero.
- Buyer QR/PDF: 403 si blocked; notification processor respeta `forceOverride`.
- Seeds demo+terror sincronizan USED→blocked; schema+migration + client regenerado.
- Verificado en disco: working tree limpio; `main...HEAD` = ahead 1 (tip no en main).

## A medias
- Migraciones no aplicadas en DB (Adam: migrate deploy).
- UI taquilla OrderTicketActions honesty (badge/disable) del sibling willcall aún no portada (API ya gated).
- Merge a main: sole merger cuando Adam diga (junto access-rules / order-resend siblings).

## Siguiente
1. Sole merger: merge `cursor/entry-email-integrate` (no este agente).
2. `prisma migrate deploy` + smoke ENTRY→resend 403→force ADMIN ok→EXIT→sigue blocked→reingreso OK.
3. Opcional: UI taquilla honesty desde willcall sibling.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; `git reset --hard` sin pedido de Adam; merge a main sin pedido
