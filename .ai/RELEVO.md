# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Accesos FICTI ya no depende de `manager.demo` (NXDOMAIN). Panel embebe Nest **same-origin** (`panel…/embed/access`); nginx DO → Hetzner `manager.terror` con `X-EBT-Public-Host=panel` → tenant demo.

## Hecho (este turno)

### Causa raíz
Iframe/links a `https://manager.demo.experiencebt.com.mx` → **NXDOMAIN** (sin A/ACME). UI “manda a subdominios que no existen”.

### Fix arquitectura
- **DO nginx** `zz-panel.conf`: proxy `/embed/`, `/_next/`, `/scanner`, `/access-zones`, `/access/` → `https://manager.terror…` + `X-EBT-Public-Host: panel.experiencebt.com.mx`.
- **Flask:** `NEST_ACCESS_BASE_URL=https://panel.experiencebt.com.mx` (iframe same-origin).
- **Nest:** `X-EBT-Public-Host` en middleware; login embed en `/embed/login` (no choca con Flask `/login`); CORS API incluye panel.
- Docs: `PANEL-ACCESS-EMBED.md`, `MAPA-PANELES.md`, checklist.

### Smoke
- `panel…/embed/access` → 200, title **FICTI · Panel**
- `panel…/scanner?embed=1`, `/access-zones`, `/access/reports` → 200
- `panel…/login` (Flask) → 200
- `manager.terror…` → sigue Casa del Terror

## A medias / blockers — Adam
1. Rotar seed `Demo.2026`.
2. (Opcional) A `manager.demo` ya **no** es necesario para Accesos.
3. (Opcional) quitar `typescript.ignoreBuildErrors` en VPS admin.

## Cómo abrir
1. `https://panel.experiencebt.com.mx` → **Control de accesos → Accesos**
2. Iframe: `https://panel.experiencebt.com.mx/embed/access`
3. Login Nest en iframe: `/embed/login` · `admin@demo.experiencebt.com.mx`

## No tocar
Cutover DNS `panel.` a Nest; apex/admin/demo; terror aparte; nexara ACME; `git reset --hard` / `clean` / `stash drop`
