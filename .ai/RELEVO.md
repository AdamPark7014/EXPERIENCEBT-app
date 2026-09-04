# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/domain-align-com-mx

## 3 líneas
P0 platform-admin: root de nuevos clientes ya es `experiencebt.com.mx` (env `PLATFORM_EVENT_ROOT`). UI de Alta + checklist DNS post-create alineados. BrandPreviews ya estaba en `.com.mx`. Sin cutover admin/apex DNS.

## Hecho
- `admin.service.ts`: `PLATFORM_EVENT_ROOT = process.env.PLATFORM_EVENT_ROOT?.trim() || 'experiencebt.com.mx'`.
- Clients UI hint → `…experiencebt.com.mx`; checklist copy-paste de los 3 hosts de `eventHostnames` + nota Traefik/GoDaddy manual.
- DTO comment + `deploy/experiencebt.env.example` documentan `PLATFORM_EVENT_ROOT`.
- (turno previo) docs/env/CTA/payments + next.config allowlists a `.com.mx`.

## A medias / falta vs pedido original
- Apex corporativo / `admin.` cutover — **no tocado** (sigue DO).
- Mercado Pago tokens reales en VPS.
- Dump gafetes DO; rebuild API limpia; rotar seed passwords.
- Otros docs históricos con `.com` — fuera de este P0.

## Siguiente
1. Merge `cursor/domain-align-com-mx` → main cuando Adam diga.
2. En VPS: si `.env` real aún tiene hosts `.com`, alinear a `.com.mx` (sin commitear secretos).
3. MP + cutover solo con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
