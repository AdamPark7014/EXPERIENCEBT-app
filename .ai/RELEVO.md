# RELEVO

- **Último turno:** claude-code
- **Fecha:** 2026-09-07
- **Rama:** main
- **HEAD:** `d7ca9fe` — design: corporate palette contrast + accent

## 3 líneas
Palette corporate overhaul: charcoal ink + platinum silver + **un** acento
steel-cyan. Grain bajado (~3–4 %), contraste body mejorado, CTA/portal con
acento. Servicios/contacto alineados. Deploy solo corporate en Hetzner — **OK**.

## Qué dejó el turno anterior y sigue en pie

- Branding EBT / Casa del Terror por Host (claude-code).
- `create-event-user.cjs` + altas ops@/acceso@ terror.
- SUPER_ADMIN `admin@experiencebt.com.mx` ya existe.
- Bloqueos venta: MP token/webhook, Brevo/SMTP vacíos.
- Rescate WIP admin SCSS/UI (`2ed7b39`) — **no tocado** en este turno.

## Hecho en este turno

### Commits
- `d7ca9fe` — design: corporate palette contrast + accent

### Visual (before → after)
- Mono B/N puro + grain sucio → ink `#0B0C0F` / surfaces steel-blue undertone
- Sin acento → steel-cyan `#6B9BB8` (CTA, nav active, kickers, portal edge)
- Body muddy `#b7b7b7` → cool silver `#A8B0BC` sobre charcoal
- Portal flat white stroke → gradient silver/steel + accent frame
- Grain SVG opacity 0.4 → ~0.09; washes radiales soft steel

### Tokens nuevos (`layout.module.css :root`)
| Token | Hex / valor |
|-------|-------------|
| `--ebt-bg` | `#0b0c0f` |
| `--ebt-bg-deep` | `#07080a` |
| `--ebt-surface` | `#12141a` |
| `--ebt-surface-elevated` | `#171a22` |
| `--ebt-fg` | `#f2f4f7` |
| `--ebt-muted` | `#a8b0bc` |
| `--ebt-silver` | `#c5ccd6` |
| `--ebt-silver-bright` | `#e8ecf2` |
| `--ebt-accent` | `#6b9bb8` |
| `--ebt-accent-bright` | `#8bb4c9` |
| `--ebt-cta-fg` | `#0b0c0f` |

### Archivos
- `apps/corporate/app/layout.module.css`, `layout.tsx` (themeColor)
- `apps/corporate/app/page.module.css`, `page.tsx` (SVG portal)
- `apps/corporate/components/SiteHeader.module.css`, `SiteFooter.module.css`
- `apps/corporate/app/servicios/page.module.css`, `contacto/page.module.css`

### Deploy Hetzner (solo corporate)
- Sync `apps/corporate/{app,components}` → `/opt/experiencebt/src/apps/corporate`
- Prune dangling (~217 MB); disco **85 % → 82–84 %**
- `./docker/build.sh docker/corporate.Dockerfile experiencebt-corporate:latest`
- `scripts/remote-recreate.sh corporate` → `ebt-corporate` **healthy**
- Smoke público **200**: apex, www, `/servicios`, `/contacto`
- CSS live contiene `#6b9bb8` / `#0b0c0f`

## A medias / siguiente

- Adam: secretos launch (MP, mail).
- Foto real de venue full-bleed (SVG sigue cubriendo el vacío).
- OG PNG aún del layout anterior.
- WIP admin UI rescatado en `2ed7b39` pendiente de retomar (otro turno).

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
- No tocar apps/web, API, Traefik/DNS.
- No devolver `icon-*.png` / `manifest.json` a `apps/admin/public/`.

---

# Turno claude-code — 2026-09-08 (paleta y contenido institucional)

## 3 líneas
El naranja de Pumpkin seguía vivo en toda la interfaz porque estaba en las
variables **de Sass**, que ningún `data-brand` puede alcanzar. Neutralizada la
escala base. El sitio corporativo pasó de 4 a 9 secciones con quiénes somos,
misión, visión, valores, proceso, público y FAQ.

## Por qué seguía saliendo naranja
`brands.scss` remapea las variables CSS (`--bl-*`) por `data-brand`, y eso
funcionaba. Pero `packages/ui/src/styles/_variables.scss` definía la escala
`$accent-*` completa en naranja Pumpkin y `$gray-*` en cremas —pese al comentario
que decía «neutros fríos»—. Esas son variables de **Sass**: se compilan dentro de
cada componente, así que ningún atributo en `<html>` podía cambiarlas. Medido
sobre la CSS servida: 73 literales cálidos activos fuera de la rama pumpkin.

## Hecho
- `_variables.scss`: `$gray-*` a neutros reales y `$accent-*` a plata.
- `theme.scss`: el tema oscuro base tenía bordes ámbar y textos crema.
- Barrido de 218 literales cálidos a tokens en 20 hojas del admin, más 53 en
  `login.module.scss`.
- `LogoMark` (chrome y login): eran una «R» genérica —en pantalla leía «RI»— y
  tres rayas tipo menú. Ahora son las marcas reales: la E en el aro y el vano
  con la rendija roja. Fuera el respaldo `PumpkinMark`.
- `InstallAppPrompt`: se descartaba en `sessionStorage`, así que volvía en cada
  pestaña nueva. Ahora `localStorage` (una vez por equipo), se descarta también
  al instalar y escucha `appinstalled`.
- Corporativo: acento azul acero `#6b9bb8` → plata, y cinco secciones nuevas.

## Verificado en producción
Literales cálidos activos en la CSS servida del admin: **73 → 35 → 0 naranja**
en el login. Apex: 9 secciones, `--ebt-accent` = `#8f959f`, página de ~2000 a
4248 px de alto.

## A medias / siguiente
- **Copy institucional sin cifras**: no hay clientes atendidos, boletos vendidos
  ni años de operación porque no están verificados. Si Adam los da, van en
  `PROPOSITO`/`PUBLICO` de `apps/corporate/app/page.tsx`.
- El sitio no tiene fotografía real, solo la marca. Falta material del cliente.
- La rama `html[data-brand='pumpkin']` sigue en `brands.scss`: está inerte en
  todos los hosts vivos, pero `apps/web` aún usa `pumpkin` como tenant.
- **Sin verificar**: en el dashboard autenticado Adam reporta cajas vacías donde
  van los títulos de grupo del sidebar. No se pudo reproducir sin iniciar sesión.

## Concurrencia
Cursor trabajó la misma rama durante todo el turno: rescató trabajo sin
commitear y reescribió `.ai/RELEVO.md` varias veces. Conviene un agente a la vez.
