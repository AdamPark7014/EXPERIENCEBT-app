# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/manager-ui-polish

## 3 líneas
Pulido manager: hub `/settings` + subnav (organización/equipo/marca/pagos), empty states dashboard/equipo, tokens cream→`--bl-*`. Pagos honestos con Mercado Pago (UI + validate API) cuando `PAYMENTS_GATEWAY=mercadopago`.

## Hecho
- Settings: `layout` subnav, hub `/settings`, redirect `/settings/team` → organización?tab=team; nav Ajustes/Equipo.
- Pagos: utils/page gateway-aware (MP vs Banorte); API `validatePaymentSetup` + IPN MP con secret/headers.
- Branding/org/payments SCSS: tokens `--bl-*` (no cream Pumpkin fijo).
- Dashboard: empty states canales/actividad/alertas + pulso realtime con EmptyState usable.
- Staff/org: copy empty states más claros; breadcrumbs organization/team.

## A medias / falta vs pedido original
- Apex corporativo EXPERIENCEBT — sigue Flask en DO. **No cutover.**
- `admin.` panel plataforma — sigue DO (otros agentes).
- Mercado Pago live: aún falta `MP_ACCESS_TOKEN` / `MP_WEBHOOK_SECRET` en VPS (UI ya lo dice).
- Dump gafetes DO; rebuild API limpia; rotar seed passwords.

## Siguiente
1. Merge `cursor/manager-ui-polish` a main cuando Adam revise.
2. Adam: poner secrets MP en Hetzner y hard-refresh manager → Pagos.
3. Corporativo / `admin.` solo cuando Adam pida cutover.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
