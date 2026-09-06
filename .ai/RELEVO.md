# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main
- **HEAD:** (cerrar este turno)

## 3 líneas
Polish profesionalización sin commitear de 3 agentes: storefront (footer único, hold copy, OG, ebt_* auth), corporate (home/servicios/contacto + metadata), API/admin (Swagger off en prod + brand ExperienceBT, mail, devices/billing Próximamente).
Commit + deploy Hetzner web/corporate/admin/api; smoke apex + terror + /api/docs 404 + health.
demo/panel DO y FICTI sin tocar.

## Hecho
- **Storefront (`apps/web`):** footer único vía `SiteFooterHost` (quitado Footer duplicado en `page.tsx`); `hold.ts` + copy dinámico en cart/event; `DEFAULT_OG_IMAGE` en layout/home; auth keys `ebt_token`/`ebt_user` con migración one-shot desde `pumpkin_*`
- **Corporate (`apps/corporate`):** home/servicios/contacto enriquecidos + CSS; metadata ExperienceBT en layout (OG/twitter/robots)
- **API:** Swagger solo si `NODE_ENV !== 'production'`; título/descripción ExperienceBT; log sin URL docs en prod
- **Mail:** default from `noreply@experiencebt.com.mx`, brand `ExperienceBT` (sin fallback BOLETERA/Pumpkin)
- **Admin:** devices estaciones escáner + billing plataforma → EmptyState «Próximamente»

## A medias / P1 restante
- Quitar `ignoreBuildErrors` cuando se limpie deuda TS admin
- Asset OG real (hoy placeholder `/pumpkin/night.svg`)
- Modelo `ScannerDevice` + heartbeat en servidor (UI ya dice Próximamente)
- Redis throttle (scan/rate-limit durable)
- `paymentsConfigured: false` en health (MP token VPS — preexistente)

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo / corporate. en SAN ACME sin A DNS
