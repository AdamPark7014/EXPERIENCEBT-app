# Embed: control de accesos panel → Nest (demo / FICTI)

**No cutover DNS de `panel.`** Flask sigue en DO. Terror (`manager.terror`) es otro evento.

## Quién es quién

| Superficie | Host / path | Rol |
|------------|-------------|-----|
| Panel FICTI (UX entrada) | `https://panel.experiencebt.com.mx` | Flask registros + **vista Accesos** |
| Motor Nest demo (same-origin) | `https://panel.experiencebt.com.mx/embed/access` | nginx → Hetzner Nest; tenant **demo** vía `X-EBT-Public-Host` |
| Terror (aparte) | `https://manager.terror.experiencebt.com.mx` | No usar como iframe FICTI (salvo upstream interno del proxy) |

**No usar** `manager.demo.experiencebt.com.mx` — **NXDOMAIN** (sin A record / sin cert ACME).

## Cómo abrir accesos (Adam / ops)

1. Entra a `https://panel.experiencebt.com.mx` (sesión Flask Interno o Promotor).
2. Sidebar → **Control de accesos → Accesos**.
3. Iframe carga **same-origin** `https://panel.experiencebt.com.mx/embed/access`.
4. Login Nest **dentro del iframe** en `/embed/login` (no el `/login` Flask):
   - Ops: `admin@demo.experiencebt.com.mx` / seed `Demo.2026` (**rotar**)
   - Informes: `promotor@demo.experiencebt.com.mx`
5. Botones **Abrir hub / Escáner / Zonas / Informes** abren las mismas rutas en pestaña (también same-origin).

## URLs Nest (vía panel)

| Módulo | Path (bajo panel.) |
|--------|---------------------|
| Hub embed | `/embed/access` |
| Login Nest | `/embed/login` |
| Escáner | `/scanner?embed=1` |
| Escáner móvil | `/scanner/mobile?embed=1` |
| Zonas | `/access-zones?embed=1` |
| Informes | `/access/reports?embed=1` |

`?embed=1` oculta el chrome Nest (sidebar/topbar) para caber en el iframe.

## Contrato técnico

- **nginx DO** (`panel/deploy/zz-panel.conf`): `location` `/embed/`, `/_next/`, `/scanner`, `/access-zones`, `/access/` → `https://manager.terror.experiencebt.com.mx` con:
  - `Host: manager.terror…` (Traefik + TLS vivo)
  - `X-EBT-Public-Host: panel.experiencebt.com.mx` (Nest → tenant demo)
- **Nest middleware:** lee `X-EBT-Public-Host`; `panel.` = `legacy_panel` / slug `demo`.
- **frame-ancestors / X-Frame-Options:** iframe same-origin; Nest sigue permitiendo panel por si hay deep-link cruzado.
- **CORS API:** incluye `https://panel.experiencebt.com.mx`.
- **Env Flask:** `NEST_ACCESS_BASE_URL=https://panel.experiencebt.com.mx` (default).

## Código

- Nest: `apps/admin/app/embed/`, `middleware.ts`, `lib/embed-auth.ts`, `PlatformShell` embed mode
- Flask/nginx: `EVENTO-ELISA-app/panel` — nav Accesos + `zz-panel.conf`

## Deploy

1. EXPERIENCEBT: rebuild/recreate `manager` (+ API CORS) en Hetzner.
2. ELISA: subir `zz-panel.conf` + panel app; `nginx -s reload`; recreate `eventos_panel_web` con `NEST_ACCESS_BASE_URL=https://panel.experiencebt.com.mx`.
3. **No** hace falta A `manager.demo`.
