# RELEVO

- **Último turno:** claude-code
- **Fecha:** 2026-09-07
- **Rama:** main
- **HEAD:** `90dc6b3` — design: corporate apex v2 richer composition

## 3 líneas
Apex corporate v2 desplegado: hero asimétrico + SVG portal/venue, pilares con
iconos, “cómo operamos”, servicios/contacto alineados. Smoke apex/www/servicios/
contacto → **200**; `ebt-corporate` healthy. Disco VPS ~84 %.

## Qué dejó el turno anterior y sigue en pie

- Scripts API en imagen; launch-readiness en VPS.
- Bloqueos launch: MP token/webhook, Brevo/SMTP, cero SUPER_ADMIN.

## Hecho en este turno

### Commits
- `90dc6b3` — design: corporate apex v2 richer composition

### Visual (before → after)
- Hero vacío + outline BT → split editorial + plano SVG arquitectónico (portal, filas, metal, sheen ambient)
- Pilares = columnas de texto → iconos geométricos SVG + jerarquía
- Strip genérico → “cómo operamos” (infra propia / multi-tenant / acceso) + cierre institucional
- Header/footer y servicios/contacto alineados al mismo lenguaje

### Deploy Hetzner (solo corporate)
- Sync `apps/corporate/{app,components}` → `/opt/experiencebt/src/apps/corporate`
- Prune dangling (0B; disco ya ~82–84 %)
- `./docker/build.sh docker/corporate.Dockerfile experiencebt-corporate:latest` desde `/opt/experiencebt/src`
- `scripts/remote-recreate.sh corporate` → `ebt-corporate` healthy
- Smoke público **200**: apex, www, `/servicios`, `/contacto`

## A medias / siguiente

- Adam: secretos launch (MP, mail, PLATFORM_ADMIN_*) → seed SUPER_ADMIN.
- Asset fotográfico real de venue/escenario: el SVG cubre el vacío; una foto full-bleed lo llevaría al siguiente nivel.
- OG PNG aún del layout anterior.

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
- No tocar apps/web, API, Traefik/DNS.

---

# Turno claude-code — 2026-09-07 (branding)

> Añadido al final y no sobrescrito: cursor estaba editando este archivo al
> mismo tiempo. El protocolo pide **un agente a la vez sobre la misma rama**.

## 3 líneas
Identidad propia para ExperienceBT y Casa del Terror. Las siete superficies
servían la calabaza naranja de Pumpkin o ningún icono; los iconos y el
manifiesto del admin ahora se resuelven **por Host**, porque esa imagen sirve
dos marcas. Desplegado y verificado: cero calabazas.

## Estado antes de tocar (medido)

| Superficie | Servía |
|------------|--------|
| `experiencebt.com.mx` | nada (404) |
| `admin.experiencebt.com.mx` | calabaza Pumpkin naranja |
| `terror.` | declaraba `/favicon.ico` → **404** |
| `taquilla.terror.` | calabaza |
| `manager./admin./acceso.terror.` | calabaza |

Los cuatro paneles servían **el mismo archivo** (mismo sha256). El manifiesto
del admin decía siempre «Casa del Terror · Panel», así que instalar la PWA desde
`admin.experiencebt.com.mx` dejaba una app con el nombre de un cliente.

## Hecho

**Dos identidades nuevas** (no existía ninguna):
- **ExperienceBT** — negro `#0a0a0c`, plata `#c9ccd1`. Una E de tres barras en
  un aro fino; de lejos lee como boletos apilados.
- **Casa del Terror** — mismo negro y plata más una rendija roja (`#961a1e` /
  `#ce2a2a`): un vano con la puerta entreabierta. **Sin naranja** — ese color
  era de Pumpkin.

Criterio: leerse a **16 px**, el tamaño real de una pestaña. La primera versión
de la puerta era un arco alto y estrecho que a 16 px leía como una «n»; se
rehízo ancha y con marco grueso. Juegos 512/192/180/64/32/16, maskable, `.ico`
multi-tamaño y lockup 1600×420.

**Iconos por Host en `apps/admin`** (cuatro dominios, dos marcas):
- `lib/brand-assets.ts` — Host → marca. Un tenant sin marca cae en ExperienceBT,
  no en la del cliente anterior.
- `lib/brand-file.ts` + `app/{icon-192.png,icon-512.png,favicon.ico,manifest.json}/route.ts`,
  `force-dynamic` y `Vary: Host`.
- **Borrados** `public/icon-192.png`, `public/icon-512.png`,
  `public/manifest.json`: un estático tiene prioridad sobre un route handler.
  **Al sincronizar hay que borrarlos también en `/opt/experiencebt/src` — el
  `tar -x` no elimina.**
- `sw.js` a `v3`: precachea el icono con cache-first; sin subir versión el staff
  seguiría viendo la calabaza.

**Resto**: `apps/web` favicon real (antes declaraba un `.ico` inexistente);
`apps/taquilla` iconos reemplazados y `sw` a v5; `apps/corporate` no declaraba
ninguno y ahora lleva ExperienceBT — el rediseño v2 de cursor no se tocó.
Tarjetas Open Graph regeneradas con el símbolo de cada marca.

## Verificado en producción

| Superficie | Marca servida |
|------------|---------------|
| `experiencebt.com.mx`, `admin.experiencebt.com.mx` | ExperienceBT (`24e62816122e`) |
| `terror.`, `taquilla.terror.`, `manager./admin./acceso.terror.` | Casa del Terror (`687146a9b8a9`) |

- **Cero** superficies con la calabaza (sha viejo `3f7f1c6c4bb7`).
- `admin.` y `manager.terror.` son el **mismo contenedor** y sirven iconos
  distintos: la resolución por Host funciona.
- Manifiestos: `admin.` → «ExperienceBT · Plataforma»; `manager./acceso.` →
  «Casa del Terror · Panel»; `taquilla.` → «Casa del Terror · Taquilla».
- `favicon.ico` 200 `image/x-icon`.

## Corrección al RELEVO de cursor
«Bloqueos launch: … cero SUPER_ADMIN» ya **no** aplica: se creó
`admin@experiencebt.com.mx`, login probado (201, rol SUPER_ADMIN,
`tenant:manage`). MP token/webhook y Brevo/SMTP **sí** siguen vacíos.

## A medias / siguiente
- **FICTI, `demo.` y `panel.` se dejaron como estaban**, por indicación de Adam.
  Anotado: el favicon de `demo.` es el logotipo blanco sobre transparente y en
  pestaña clara desaparece.
- El generador de las marcas vive en el scratchpad de la sesión, no en el repo.
- Al dar de alta un cliente nuevo hay que añadirlo a `POR_TENANT` en
  `lib/brand-assets.ts`, o servirá la marca de ExperienceBT.

## No tocar
- **No devolver `icon-*.png` ni `manifest.json` a `apps/admin/public/`**:
  sombrean los route handlers y las siete superficies volverían a compartir
  icono.
