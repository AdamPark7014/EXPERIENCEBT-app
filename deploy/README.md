# Deploy — ExperienceBT platform (Hetzner / Traefik)

Compose: [`experiencebt-platform.yml`](./experiencebt-platform.yml).  
Live zone: **`.com.mx`**. Hetzner `5.78.215.109`.  
**demo. / panel.** stay on DigitalOcean (`147.182.128.128`) — FICTI.

Day-to-day rebuild / push / recreate:  
[`docs/DEPLOY-ITERATE.md`](../docs/DEPLOY-ITERATE.md).

## Hosts (fase 9 — boletera + terror)

| Host | Service | Notes |
|------|---------|--------|
| `experiencebt.com.mx` / `www` | `corporate` | Landing boletera |
| `admin.experiencebt.com.mx` | `manager` + `/api` | Platform SUPER_ADMIN (todos los eventos) |
| `terror.experiencebt.com.mx` | `web` + `/api` | Storefront Casa del Terror |
| `taquilla.terror.experiencebt.com.mx` | `taquilla` + `/api` | POS |
| `manager.terror.experiencebt.com.mx` | `manager` + `/api` | Organizer (cliente) |
| `admin.terror.experiencebt.com.mx` | same `manager` + `/api` | Organizer full / boletera ops del evento |
| `acceso.terror.experiencebt.com.mx` | same `manager` + `/api` | Access-only chrome — **A → Hetzner required** |
| `panel.experiencebt.com.mx` | DigitalOcean | FICTI ops — **do not route here** |
| `demo.experiencebt.com.mx` | DigitalOcean | FICTI registro — **do not route here** |
| `manager.demo…` | optional Traefik label | **Disabled** — NXDOMAIN burns ACME |
| `corporate.` | not in Traefik SAN | Apex/www only until A exists |

`CORS_ORIGIN` (api): live hosts above + `panel.` (DO). No `manager.demo` / `corporate.` ghosts.

## Cabeceras de seguridad (middleware Traefik)

Dos middlewares definidos por labels en este compose, no en el proveedor de
archivos: así viven en este repo y no en el directorio de NEXARA.

| Middleware | Routers | Qué añade |
|------------|---------|-----------|
| `ebt-sec` | `ebt-api`, `ebt-manager`, `ebt-admin-terror`, `ebt-acceso-terror`, `ebt-admin-platform` | HSTS 1 año · `X-Content-Type-Options` · `Referrer-Policy` |
| `ebt-sec-pub` | `ebt-web`, `ebt-taquilla`, `ebt-corporate` | lo anterior **+ `frameDeny`** |

Por qué la división:

- **Nada de `frameDeny` en las superficies del admin.** `apps/admin/middleware.ts`
  borra `X-Frame-Options` a propósito para que `panel.experiencebt.com.mx` (FICTI,
  DigitalOcean) embeba los módulos de acceso vía `frame-ancestors`. Ponerlo aquí
  rompería ese embed.
- **Nada de `Permissions-Policy` desde Traefik.** Next sirve
  `wake-lock=(self)` en manager/taquilla; pisarlo apaga el `KeepAwake` de las PDA.
- **HSTS sin `includeSubDomains`.** `demo.` y `panel.` viven en DigitalOcean y no
  los controlamos desde aquí; forzarles HTTPS por herencia del apex es un riesgo
  que no compensa.
- Las definiciones se **repiten por servicio** a propósito: el proveedor docker de
  Traefik solo lee labels de contenedores vivos, así que una definición única
  desaparecería al parar ese contenedor y dejaría a los demás routers apuntando a
  un middleware inexistente.

## Indexación

`robots.txt` por app (App Router, `app/robots.ts`):

| App | Regla |
|-----|-------|
| `corporate` (apex) | `Allow: /` + `sitemap.xml` |
| `web` (storefront) | `Allow: /`, salvo `/cart` `/checkout` `/cuenta` `/login` `/api/` + `sitemap.xml` |
| `admin` (4 superficies) | `Disallow: /` |
| `taquilla` (POS) | `Disallow: /` |

Antes no había ninguno: los paneles de operación eran rastreables.

## Tarjetas Open Graph

PNG 1200×630 reales en `apps/web/public/og/` y `apps/corporate/public/og/`.
Iban a `/pumpkin/night.svg`: **los rastreadores de WhatsApp, Facebook y X
descartan el SVG**, así que cada enlace compartido salía sin imagen. La imagen
por evento vive en `EventConfig.ogImage`, no hardcodeada.

## Let's Encrypt

Prod certs on existing terror hosts. New hosts (`admin.`, apex, `admin.terror`, `acceso.terror`) get HTTP-01 via Traefik labels — ensure DNS A exists **before** recreate or ACME fails for that host only.

## Out of scope

- Moving `demo.` / `panel.` off DO
- Restarting global Traefik / nexara ACME

## Scripts

```powershell
pwsh -File deploy/scripts/push-to-hetzner.ps1
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends
```

```bash
# On VPS after image build:
cd /opt/experiencebt && bash scripts/remote-recreate.sh api manager
docker compose -f experiencebt-platform.yml up -d --force-recreate --no-deps corporate
```

Env template: [`.env.example`](./.env.example) — no real MP secrets.
