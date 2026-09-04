# Embed: control de accesos panel → Nest (demo / FICTI)

**No cutover DNS de `panel.`** Flask sigue en DO. Terror (`manager.terror`) es otro evento.

## Quién es quién

| Superficie | Host | Rol |
|------------|------|-----|
| Panel FICTI (UX entrada) | `https://panel.experiencebt.com.mx` | Flask registros + **vista Accesos** que embebe Nest |
| Motor Nest demo | `https://manager.demo.experiencebt.com.mx` | `apps/admin` slug `demo` (escáner / zonas / informes) |
| Terror (aparte) | `https://manager.terror.experiencebt.com.mx` | No embeber en panel FICTI |

## Cómo abrir accesos (Adam / ops)

1. Entra a `https://panel.experiencebt.com.mx` (sesión Flask Interno o Promotor).
2. Sidebar → **Control de accesos → Accesos**.
3. Iframe carga `https://manager.demo.experiencebt.com.mx/embed/access`.
4. Login Nest **dentro del iframe** (sesión distinta a Flask):
   - Ops: `admin@demo.experiencebt.com.mx` / seed `Demo.2026` (**rotar**)
   - Informes: `promotor@demo.experiencebt.com.mx`
5. Si el iframe falla (DNS o cookies 3rd-party): botones **Abrir hub / Escáner / Zonas / Informes** abren en pestaña.

## URLs Nest (demo)

| Módulo | Path |
|--------|------|
| Hub embed | `/embed/access` |
| Escáner | `/scanner?embed=1` |
| Escáner móvil | `/scanner/mobile?embed=1` |
| Zonas | `/access-zones?embed=1` |
| Informes | `/access/reports?embed=1` |

`?embed=1` oculta el chrome Nest (sidebar/topbar) para caber en el iframe.

## Contrato técnico

- **frame-ancestors:** Nest middleware / `next.config` permiten `https://panel.experiencebt.com.mx`.
- **postMessage** (opcional): `{ source: 'experiencebt-embed', type: 'ready', path }` → origin panel.
- **Env Flask:** `NEST_ACCESS_BASE_URL` (default `https://manager.demo.experiencebt.com.mx`).
- **DNS:** hace falta A `manager.demo.experiencebt.com.mx` → `5.78.215.109` para HTTPS del motor. **No** mover A de `panel.`.

## Código

- Nest: `apps/admin/app/embed/`, `middleware.ts`, `PlatformShell` embed mode
- Flask: `EVENTO-ELISA-app/panel` — nav Accesos + `vista-accesos` iframe

## Deploy

1. EXPERIENCEBT: rebuild/recreate `manager` en Hetzner con rutas `/embed/*`.
2. ELISA panel: redeploy `eventos_panel_web` en DO (templates/js/css/app.py).
3. GoDaddy: solo A `manager.demo` si aún no existe.
