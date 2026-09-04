# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/entry-email-integrate
- **Worktree:** EXPERIENCEBT-app-entry-email-integrate

## 3 líneas
Integra entry-email-block sobre access-entry-exit-rules: ENTRY (currentlyInside) marca `emailDeliveryBlocked` sticky; EXIT no lo limpia. Resend/edit-resend admin+taquilla gated; `force:true` solo ADMIN/SUPER_ADMIN. Seed demo+terror sincronizan el flag en USED.

## Hecho
- Base: `cursor/access-entry-exit-rules` + cherry-pick `270a33c` (conflictos resueltos).
- `admitTicket`: `emailDeliveryBlocked:true` + `markEmailDeliveryBlockedAfterEntry`; EXIT no toca el flag.
- Admin: resend + updateBuyerEmail gated; force solo ADMIN/SUPER_ADMIN + audit `ORDER_EMAIL_FORCE_RESENT`.
- Taquilla: `/orders/:id/resend-email` + PATCH buyer-email (resend opcional) — 403 si blocked, sin force de cajero.
- Seeds: demo `seed.ts` marca USED→blocked; `seed-terror.ts` sync idempotente para USED.
- Schema+migration email block + presence; prisma client regenerado.

## A medias
- Migraciones no aplicadas en DB (Adam: migrate deploy).
- UI taquilla OrderTicketActions del sibling willcall aún no portada (API ya gated).
- Merge a main cuando Adam apruebe (junto access-rules / order-resend siblings).

## Siguiente
1. `prisma migrate deploy` + smoke ENTRY→resend 403→force ADMIN ok→EXIT→sigue blocked→reingreso OK.
2. Opcional: UI taquilla honesty (badge/disable) desde willcall sibling.
3. Merge a main cuando Adam diga.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
