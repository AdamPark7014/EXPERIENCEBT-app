# RELEVO

- **Último turno:** claude-code
- **Fecha:** 2026-09-06
- **Rama:** main
- **HEAD anterior:** `ef7c8b6` (cursor)

## 3 líneas
Pase de endurecimiento sobre la fase 9 que cerró Cursor: cabeceras de seguridad
en las 7 superficies de Hetzner, `robots.txt` en las cuatro apps, tarjetas Open
Graph PNG reales y dos bugs de tipos pagados (con eso salió `ignoreBuildErrors`).
Build en servidor + recreate de `api web manager taquilla corporate`. Verificado
en producción. `demo.` / `panel.` (DO) sin tocar.

## Qué dejó Cursor y sigue en pie (verificado, no de memoria)

La enrutación de fase 9 está completa y viva. Una sola imagen `pumpkin-admin`
sirve cuatro superficies resueltas por `Host` en `packages/shared/host-routing.ts`:

| Host | Contenedor | Superficie |
|------|-----------|-----------|
| `experiencebt.com.mx` + `www` | `ebt-corporate` | landing boletera |
| `admin.experiencebt.com.mx` | `ebt-manager` | `platform_admin` (todos los eventos) |
| `terror.` | `ebt-web` | storefront |
| `taquilla.terror.` | `ebt-taquilla` | POS |
| `manager.terror.` | `ebt-manager` | `event_manager` (cliente) |
| `admin.terror.` | `ebt-manager` | `event_admin` (ops boletera del evento) |
| `acceso.terror.` | `ebt-manager` | `event_access` (solo accesos) |
| `/api` en esos hosts | `ebt-api` | API |

## Hecho en este turno

### Cabeceras de seguridad (`deploy/experiencebt-platform.yml`)
No había **ninguna** en las 8 superficies. Dos middlewares por labels:

- `ebt-sec` → api + las 4 superficies del admin: HSTS 1 año, `nosniff`,
  `Referrer-Policy`.
- `ebt-sec-pub` → web, taquilla, corporate: lo anterior **+ `frameDeny`**.

Tres decisiones que hay que respetar si alguien las toca:

1. **Sin `frameDeny` en las superficies del admin.** `apps/admin/middleware.ts`
   borra `X-Frame-Options` a propósito para que `panel.` (FICTI, DO) embeba los
   módulos de acceso vía `frame-ancestors`. Verificado que el embed sigue vivo.
2. **Sin `Permissions-Policy` desde Traefik.** Next sirve `wake-lock=(self)` en
   manager/taquilla; pisarlo apaga el `KeepAwake` de las PDA.
3. **HSTS sin `includeSubDomains`.** `demo.` y `panel.` viven en DO y no los
   controlamos; heredarles HTTPS forzado desde el apex es riesgo sin ganancia.

Las definiciones se repiten por servicio a propósito: el proveedor docker de
Traefik solo lee labels de contenedores **vivos**.

### Indexación
No existía `robots.txt` en ninguna app: los paneles de operación eran
rastreables. Ahora `app/robots.ts` en las cuatro —
`corporate` y `web` con `Allow` + `sitemap.xml` (3 y 9 URLs), `admin` y
`taquilla` con `Disallow: /`.

### Tarjetas Open Graph
`DEFAULT_OG_IMAGE` era `/pumpkin/night.svg`. **Los rastreadores de WhatsApp,
Facebook y X descartan el SVG**, así que todo enlace compartido salía sin
imagen — y WhatsApp es el canal de difusión real del evento. Ahora PNG 1200×630
en `apps/web/public/og/` y `apps/corporate/public/og/`, con `width`/`height`/`alt`
declarados. La imagen es campo de `EventConfig.ogImage`, no hardcodeada, así que
el próximo cliente trae la suya.

### Bugs de tipos pagados → fuera `ignoreBuildErrors`
- `apps/admin/lib/query-keys.ts`: `access:` estaba declarado **dos veces**
  (líneas 37 y 97). En JS gana el último, así que el primer bloque era código
  muerto: editarlo no habría tenido efecto. Quitado el primero (el segundo es
  superconjunto, no cambia ninguna clave en runtime).
- `apps/admin/lib/use-admin-surface.ts`: `mode` estaba tipado
  `'platform' | 'manager'`, pero `resolveAdminSurfaceMode` devuelve también
  `'access'`. La superficie `acceso.{evento}` existía en runtime y no en el tipo.
- Con eso `apps/admin` compila limpio y se quitó `ignoreBuildErrors` de
  `next.config.ts`. **Confirmado**: la imagen construyó sin la puerta abierta.

### `serverActions.allowedOrigins`
La fase 9 sumó `admin.terror.` y `acceso.terror.` a Traefik pero **no** a
`allowedOrigins`. Next 15 rechaza la acción si el `Origin` no está en la lista,
así que esas dos superficies quedaban sin Server Actions. Añadidos en `admin`,
`web` y `taquilla` (variantes `.com.mx` y `.com`). El `CORS_ORIGIN` del API sí
los traía — ese estaba bien.

## Verificado en producción (2026-09-06, medido)

- 7 superficies Hetzner: HSTS `max-age=31536000` + `nosniff` +
  `strict-origin-when-cross-origin`; `X-Frame-Options: DENY` solo en
  apex/terror/taquilla.
- `robots.txt` 200 en las 6 comprobadas, con la regla correcta cada una.
- `sitemap.xml` 200 — apex 3 URLs, terror 9.
- `og/terror.png` y `og/experiencebt.png` 200 `image/png`; `og:image` apunta a
  ellas; cero rastros de `pumpkin/night.svg` en el HTML servido.
- Sin regresión: API health 200, `/api/docs` 404, `/boletos` 200, taquilla 200,
  `frame-ancestors` del embed intacto, `demo.` 200 y `panel.` 302 en DO.

## A medias / siguiente

- **Chrome de `admin.terror` / `acceso.terror` parpadea.** `adminSubtitleForSurface`
  existe y está bien cableado, pero `useSurfaceBrand` es hook de cliente: el SSR
  pinta «Panel del organizador» y el subtítulo correcto entra tras la hidratación.
  El middleware ya pone `x-ebt-surface`; la solución es resolverlo en
  `apps/admin/app/layout.tsx` y pasarlo como estado inicial del hook
  (`apps/admin/lib/surface-brand.ts`). Es la diferencia visible entre lo que
  `docs/MAPA-PANELES.md` promete y lo que se ve al cargar.
- `apps/web/tsconfig.tsbuildinfo` está **versionado**: es artefacto de build y
  ensucia cada diff. Sacarlo con `git rm --cached` + `.gitignore`.
- Pendientes P1 que siguen del turno de Cursor: modelo `ScannerDevice` +
  heartbeat, throttle durable en Redis, `paymentsConfigured: false` en health
  (falta token MP en el VPS).
- Disco del Hetzner al **81 %** (15 G libres). Cada build de 4 imágenes deja
  capas; conviene `docker image prune` antes del próximo pase.

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI). Producción con registros diarios.
- No poner `frameDeny` ni `Permissions-Policy` en las superficies del admin
  (rompe el embed de `panel.` y el `KeepAwake` de las PDA).
- No añadir `includeSubDomains` al HSTS mientras `demo.`/`panel.` estén en DO.
- No reintroducir `manager.demo` / `corporate.` en el SAN de ACME sin registro A.
