# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/entry-email-block
- **Worktree:** EXPERIENCEBT-app-entry-email-block

## 3 líneas
Tras el primer ENTRY, correo/PDF/QR por enlace quedan inhabilitados para siempre (EXIT no desbloquea). Override manager con audit `forzar reenvío`. Coordinar con `cursor/access-entry-exit-rules`: llamar `markEmailDeliveryBlockedAfterEntry` en admitTicket.

## Hecho
- Schema: `Ticket.emailDeliveryBlocked`; `Order.emailDeliveryBlocked` + `emailDeliveryBlockedAt` + `ticketsEmailToken` (rota en ENTRY).
- Migration `20260904200000_entry_email_delivery_block`.
- Helper `access/email-delivery-block.ts`; hook en `admitTicket` (EXIT no limpia).
- API: resend bloqueado salvo `force`; public PDF/QR 403; worker salta jobs sin `forceOverride`.
- Admin UI: badge, botón normal oculto, **Forzar reenvío** + audit `ORDER_EMAIL_FORCE_RESENT`.

## A medias
- Sibling access-rules (presence/`currentlyInside`) aún uncommitted: debe enganchar el helper en su admitTicket al merge.
- Sibling order-resend (edit email) uncommitted: su `updateBuyerEmail`+resend debe respetar `emailDeliveryBlocked`.
- Migración no aplicada en DB local/prod de este turno.
- `.ai/RELEVO.md` en main sigue con marcadores de conflicto de merge — Adam/relevo.

## Siguiente
1. Sibling access-rules: `markEmailDeliveryBlockedAfterEntry` post-ENTRY; nunca clear en EXIT.
2. Sibling order-resend: gate en resend tras editar email.
3. `prisma migrate deploy` + smoke ENTRY→resend 403→force ok→EXIT→sigue bloqueado→reingreso ok.
4. Merge cuando Adam apruebe (junto a access-rules).

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; worktrees access-rules / order-resend (trabajo ajenos sin salvar)
