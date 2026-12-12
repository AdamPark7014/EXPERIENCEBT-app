# Estudio con IA y dominios automáticos

Módulo `apps/api/src/modules/ai-studio` (12-12-2026). Tres funciones para que un evento nuevo se arme desde la
plataforma sin código ni paneles externos:

| Función | Dónde en el panel | Endpoint |
|---|---|---|
| Mapa de asientos desde texto o plano | `/venues/:venueId/map` («Estudio de mapa», enlazado desde Inventario del evento) | `POST /ai-studio/venues/:venueId/layout/generate` |
| Marca del cliente desde su link o imagen | Configuración → Personalización → «Copiar la marca del cliente» | `POST /ai-studio/branding/analyze` |
| Subdominios: DNS, rutas, vigencia y compra | Plataforma → Dominios → «Administrar» | `/ai-studio/domains/*`, `/ai-studio/registrar/*` |
| Qué está encendido | badge en cada pantalla | `GET /ai-studio/status` |

Todo funciona **sin IA** con reglas deterministas; la IA sólo mejora la lectura (planos en imagen, redacción,
elección de colores).

## 1. IA: la Puerta IA

La IA universal del servidor es la **Puerta IA** (repo `PUERTA-IA-app`, `http://puerta-ia:8080` en la red
`proxy`). El API usa el SDK oficial `@anthropic-ai/sdk` con structured outputs (JSON Schema), así que el modelo
no puede devolver formas inválidas. Cada llamada manda `x-proceso` (`ebt-mapa-recinto`, `ebt-branding`) para que
el panel de la puerta mida costo y latencia por función.

Alta (una vez, en la PC de Adam):

```powershell
pnpm --dir C:\dev\apps\PUERTA-IA-app alta -- --nombre experiencebt --modelos claude-opus-5-5 --presupuesto 10 --rpm 30 --quitar temperature,top_p,top_k
```

Luego poner el token (`C:\dev\secrets\puerta-ia\experiencebt.token`) en `/opt/experiencebt/.env` como
`ANTHROPIC_API_KEY` y recrear `api`. `AI_MODEL` (por omisión `claude-opus-5-5`) debe estar en la lista de
modelos permitidos del proyecto en la puerta. Las peticiones usan `fallbacks: "default"` (beta
`server-side-fallback-2026-07-01`) para que una negativa del modelo se reintente en otro modelo.

## 2. Mapa desde texto o plano

1. La IA (o la heurística `specFromPromptHeuristic`) convierte la descripción en una **especificación**:
   secciones con tipo (butacas, de pie, mesas), posición respecto al escenario, filas × asientos, aforo y precio.
2. `generateLayoutFromSpec` (`packages/venue-engine/src/layout-from-spec.ts`) la vuelve geometría determinista:
   mismo texto → mismo mapa; zonas de pie venden su aforo real y dibujan hasta 300 puntos; mesas con sillas
   alrededor y etiqueta `M1…`.
3. El panel muestra la vista previa con aforo y precio sugerido por sección; «Guardar» manda **exactamente** lo
   previsualizado a `PUT /venues/:id/layout` (no se vuelve a llamar a la IA).

## 3. Marca desde link o imagen

- Link: se descarga la página con un lector anti-SSRF (sólo http/https, puertos 80/443, IPs públicas en cada
  redirección, 1.5 MB, 10 s), más hasta 4 hojas de estilo. Se extraen `theme-color`, variables `--brand/--primary`,
  colores de botones/encabezados, `og:image`, logo, favicon y tipografías.
- Imagen: el navegador mide la paleta dominante (funciona sin IA) y, con IA, la imagen se manda reducida a 1024 px.
- La IA propone roles de color, modo del hero, textos y notas; los colores inválidos o con poco contraste se
  quedan con la propuesta automática. El resultado se aplica **al borrador**; se publica con «Guardar marca».

## 4. Dominios automáticos

`experiencebt.com.mx` está registrado en **GoDaddy** y su DNS se maneja con la API de GoDaddy (desde abril de 2026
funciona con una sola cuenta/dominio; antes pedía 10 dominios). No hay que mover nameservers. Cloudflare queda
opcional: sólo para comprar dominios nuevos (Registrar API) o si algún día se mueve el DNS ahí
(`DNS_PROVIDER=cloudflare`). A partir de ahí la plataforma:

1. Crea los registros A de `{slug}`, `taquilla.{slug}`, `manager.{slug}`, `admin.{slug}`, `acceso.{slug}`
   hacia `EDGE_PUBLIC_IP` (TTL 600; el certificado lo emite Traefik).
2. Cada 5 minutos revisa contra 1.1.1.1/8.8.8.8 y **sólo cuando el host ya resuelve al servidor** escribe
   `ebt-tenant-<slug>.yml` en `TRAEFIK_DYNAMIC_DIR`. Así no se queman intentos de ACME (la regla de la bitácora).
3. Vigencia: «hasta que termine el evento» (último `endsAt` + días de gracia), «hasta una fecha» o «indefinido».
   Al vencer, quita primero la ruta y después el DNS. Todo queda en `AuditEvent` (`domains.*`).
4. Compra de dominios: Cloudflare Registrar API (beta). Se cotiza, el panel muestra precio y renovación, y la
   compra exige repetir el precio cotizado; se vuelve a cotizar justo antes y si cambió no compra. Es un cargo
   real y no reembolsable a la tarjeta de la cuenta de Cloudflare. `.mx` puede no estar soportado por la API
   (responde `extension_not_supported_via_api`).

El estado vive en `Organization.settings.domains` (sin migración).

### Puesta en marcha (una vez)

1. GoDaddy, dos caminos (el DNS funciona igual con los dos; `GET /ai-studio/status` dice `dnsProvider: "godaddy"` en ambos y
   `dnsMode` indica cuál: `gateway`, `pat` o `sso-key`):
   - **Por la puerta universal (recomendado).** La credencial de GoDaddy vive solo en la Puerta IA
     (`PUERTA-IA-app`, ruta `/godaddy/*`, ver su README, sección «GoDaddy») y este proyecto entra con su token `pia_…`,
     limitado a `experiencebt.com.mx` y a DNS. En `/opt/experiencebt/.env`: `GODADDY_GATEWAY_TOKEN` (el mismo token de
     `C:\dev\secrets\puerta-ia\experiencebt.token`) y, si hace falta otra ruta, `GODADDY_API_BASE` (por omisión
     `http://puerta-ia:8080/godaddy`; nunca la base de GoDaddy: el cliente se niega a mandar un token `pia_` allá). Con
     `GODADDY_GATEWAY_TOKEN` se ignoran `GODADDY_PAT` y las llaves directas. Alta del permiso en la PC de Adam:
     `pnpm --dir C:\dev\apps\PUERTA-IA-app godaddy -- --nombre experiencebt --dominios experiencebt.com.mx`.
   - **Directo.** Token personal (`gd_pat_…`) de developer.godaddy.com con permiso de DNS: `GODADDY_PAT` en
     `/opt/experiencebt/.env` (API v1 de registros con `Bearer`; probado el 12-12-2026). La llave clásica
     `GODADDY_API_KEY` + `GODADDY_API_SECRET` (`sso-key`) también funciona. Zona por omisión `EVENT_ROOT_DOMAIN`;
     `GODADDY_DOMAIN` si cambia.
2. Opcional, comprar dominios: cuenta de Cloudflare con tarjeta, token con `Registrar → Edit`,
   `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
3. Traefik ya usa el file provider en `/opt/traefik/config` (ahí vive `puerta-ia.yml`). Crear
   `/opt/traefik/config/ebt-tenants` con dueño del uid del contenedor api, descomentar el volumen en
   `deploy/experiencebt-platform.yml` y poner `TRAEFIK_DYNAMIC_DIR=/traefik-dynamic`. Verificar una vez que
   Traefik recarga al aparecer un archivo en la subcarpeta (`docker logs traefik`); si no, apuntar el volumen a
   la carpeta raíz del file provider (los archivos de la plataforma siempre empiezan con `ebt-tenant-`).
4. Recrear `api`. En Plataforma → Dominios el recuadro «Automatización» debe decir `godaddy` y «automáticas».

## 5. Minuta 11-12-2026 (también en este cambio)

- **Sin reingreso por evento:** `Event.metadata.access.allowReentry = false` → una segunda ENTRADA después de una
  SALIDA se rechaza con «este evento no permite reingreso». `seed-feria.ts` lo fija para la feria.
- **Cargo por servicio por evento:** `Event.metadata.serviceFee = { perTicket, rate, channels }` (por omisión
  sólo `WEB` y `API`; taquilla no paga cargo salvo que se configure). Sin configuración se usa
  `PRICING_SERVICE_FEE_RATE`.
- **Botón claro de compra:** al elegir asientos aparece junto al mapa el resumen y «Comprar N boletos · $total»;
  el botón fijo dice «Elige tu asiento» / «Comprar N boletos» en lugar de «Continuar al pago».

## Pruebas

```bash
cd apps/api
pnpm exec jest -c src/modules/ai-studio/jest.config.cjs        # mapa, marca, SSRF, rutas, vigencia
pnpm exec jest -c src/modules/access/jest.config.js            # reingreso
pnpm exec jest -c src/modules/pricing/jest.config.js           # cargo por servicio
```

## 5. Alta de un evento nuevo (promotor, marca y venta)

Decisión de Adam (12-12): **todos los promotores entran al mismo panel, `admin.experiencebt.com.mx`**, y adentro
lo ven con la marca de su evento. Cada evento tiene su propia dirección **solo para la venta de boletos**:
subdominio `{slug}.experiencebt.com.mx`, un dominio que ya tenga, o uno nuevo comprado en GoDaddy desde el panel.

Panel → Clientes → «Nuevo» (`/clients/nuevo`, solo SUPER_ADMIN con `tenant:manage`), cuatro pasos:

1. **Evento y promotor:** nombre, subdominio, correo del evento y cuenta del promotor (rol PROMOTER, contraseña
   temporal + liga para elegir contraseña de 7 días; no se manda correo).
2. **Marca y arte:** cartel/arte y logo (el navegador los reduce a ≤1600 px). «Sacar colores del arte» con IA (o
   paleta medida). Vista previa del login.
3. **Dónde se venden los boletos:** subdominio, dominio que ya tiene (`PUT /ai-studio/domains/:orgId/custom`) o
   comprar uno nuevo (GoDaddy, ver abajo). Al crear se da de alta la venta (`provision` con `surfaces: ['storefront']`).
4. **Listo:** login del promotor `https://admin.experiencebt.com.mx/login?evento={slug}`, usuario, contraseña temporal
   y «Copiar mensaje para el promotor».

**Marca en el panel central** (`apps/admin/lib/surface-brand.ts`): en `admin.experiencebt.com.mx` el login toma la
marca de `?evento={slug}` (o del último evento que entró en ese equipo, en `localStorage`) vía
`GET /tenant/brand?slug=`; ya con sesión, un usuario que no es ADMIN/SUPER_ADMIN ve el panel de organizador con
la marca de su organización (`GET /tenant/brand?org=`): colores de acento y barra lateral
(`components/shell/use-event-brand-theme.ts`), logo y tarjeta con el arte de su evento. El login tiene «¿No eres de
…? Entrar como equipo ExperienceBT». El equipo de ExperienceBT conserva el chrome negro y plata.

**Arte del evento:** `POST /admin/platform/clients/:orgId/assets` (`{kind: 'logo'|'cover', dataUrl}`) lo guarda en
`TENANT_ASSETS_DIR` (servidor `/opt/experiencebt/tenant-assets` → `/data/tenant-assets`, dueño uid 1001), validado por
bytes (PNG/JPG/WebP, ≤700 KB); público en `GET /api/v1/tenant/assets/:orgId/:file`. Logo en `Organization.logoUrl` y
`TenantTheme.logoUrl`; portada en `Organization.bannerUrl` (`coverUrl` en `/tenant/current` y `/tenant/brand`).

**Dominio propio para la venta:** `TenantTheme.customDomain` (sin www). Si el dominio está en nuestra cuenta de GoDaddy
(`GET /v1/domains/{dominio}` responde 200), se crean solos los A de `@` y `www`; si no, el panel dice qué poner en su
DNS. Traefik recibe `custom` y `custom-www` hacia la tienda cuando el dominio ya responde. La tienda reconoce el
dominio por Host (`TenantService.lookup`).

**Comprar dominio en GoDaddy** (`domains/godaddy-registrar.ts`, API v3 con el token personal): disponibilidad →
cotización (precio en micro-unidades, contratos requeridos) → compra con `consent` y `Idempotency-Key` → estado. El
panel muestra precio y contratos y exige marcar «Acepto»; el servidor vuelve a exigir el precio cotizado y una
cotización vigente. El token necesita el permiso `domains.domain:create` y la cuenta un método de pago y los datos del
titular en su perfil. Cobra a la tarjeta de la cuenta y no es reembolsable. Sin token de GoDaddy se usa Cloudflare.
