# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main
- **HEAD:** cc547b0

## 3 líneas
Polish profesionalización en main (`cc547b0`): storefront footer/hold/OG/ebt_* + corporate apex + Swagger off prod / mail ExperienceBT / admin Próximamente.
Hetzner: sync `/opt/experiencebt/src` + rebuild api/web/corporate/admin + recreate OK.
Smoke: apex 200, terror 200, `/api/docs` 404, health 200. demo/panel DO sin tocar.

## Hecho
- **Storefront:** footer único (`SiteFooterHost`); `hold.ts` + copy dinámico; `DEFAULT_OG_IMAGE`; auth `ebt_token`/`ebt_user` (+ migrate from `pumpkin_*`)
- **Corporate:** home/servicios/contacto + metadata ExperienceBT
- **API:** Swagger solo fuera de prod; brand ExperienceBT; mail from/brand ExperienceBT
- **Admin:** devices escáner + billing → «Próximamente»
- **Deploy Hetzner:** rebuild `pumpkin-api`, `pumpkin-web`, `experiencebt-corporate`, `pumpkin-admin` + `remote-recreate.sh api web manager corporate`
- Smoke: `https://experiencebt.com.mx` 200; `https://terror.experiencebt.com.mx` 200; `/api/docs` 404; `/api/v1/health` 200; log `ExperienceBT API running`

## A medias / P1 restante
- Quitar `ignoreBuildErrors` cuando se limpie deuda TS admin
- Asset OG real (hoy placeholder `/pumpkin/night.svg`)
- Modelo `ScannerDevice` + heartbeat en servidor
- Redis throttle (scan/rate-limit durable)
- `paymentsConfigured: false` en health (MP token VPS — preexistente)

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo / corporate. en SAN ACME sin A DNS
