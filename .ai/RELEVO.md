# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/domain-align-com-mx

## 3 líneas
Alineación P0 de dominio vivo: docs/env/CTA apuntan a `experiencebt.com.mx` (`.com` NXDOMAIN). Sin cutover DNS ni tokens MP reales. Default `MP_STATEMENT` en payments ya no es PUMPKIN ZONE.

## Hecho
- `deploy/experiencebt.env.example`: WEB/API/ADMIN/CORS/mail → `.com.mx`; `EXPERIENCE_HOST_ROOTS` primario `.com.mx`.
- `docs/CHECKLIST-VENTA-TERROR.md`: webhook MP y título → `terror.experiencebt.com.mx`.
- Corporate CTA `EVENTS_URL` → `https://terror.experiencebt.com.mx`.
- `packages/payments` default `MP_STATEMENT` → `EXPERIENCEBT TERROR` (slice 16).
- next.config allowlists (web/admin/taquilla/corporate): `.com.mx` primero + preview `.mx`; comentario middleware corporate.

## A medias / falta vs pedido original
- Apex corporativo / `admin.` cutover — **no tocado** (sigue DO).
- Mercado Pago tokens reales en VPS.
- Dump gafetes DO; rebuild API limpia; rotar seed passwords.
- Otros docs (`DEPLOY-HETZNER-TERROR.md`, `deploy/README.md`) aún mencionan `.com` histórico — fuera de este P0.

## Siguiente
1. Merge `cursor/domain-align-com-mx` → main cuando Adam diga.
2. En VPS: si `.env` real aún tiene hosts `.com`, alinear a `.com.mx` (sin commitear secretos).
3. MP + cutover solo con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
