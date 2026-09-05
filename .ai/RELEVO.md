# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Embed accesos quedó **vivo en deploy**: panel Flask Accesos en DO; Nest `/embed/access` en Hetzner manager. Falta solo DNS A `manager.demo` → Hetzner para HTTPS del iframe.

## Hecho (este turno)

### Hetzner (`5.78.215.109`)
- Sync embed + AuthShell cast; rebuild on-server `pumpkin-admin` + recreate `ebt-manager`.
- Smoke in-container: `GET /embed/access` → **200** + CSP `frame-ancestors` panel.
- Traefik labels `manager.demo` ya presentes; ACME falla por **NXDOMAIN** (esperado hasta DNS).
- Smoke Host `manager.terror…/embed/access` vía Traefik → **200**.

### DO panel (`147.182.128.128`)
- Path live: `/opt/EVENTOS-app/panel` · service `eventos_panel_web`.
- Subidos `app.py`, `templates/panel.html`, `static/js/panel.js`, `static/css/panel.css` (Accesos iframe).
- Compose + `.env`: `NEST_ACCESS_BASE_URL=https://manager.demo.experiencebt.com.mx`.
- Rebuild `--no-cache` + recreate; health **200**; nav Accesos + iframe src en imagen.

### Código local
- `AuthShell.tsx`: cast `brandId` (desbloquea typecheck en rebuild).
- ELISA `docker-compose.panel.yml`: pasa `NEST_ACCESS_BASE_URL` (para próximos deploys).

## A medias / blockers — Adam
1. **GoDaddy:** A `manager.demo.experiencebt.com.mx` → `5.78.215.109` (sin esto el iframe no tiene TLS; Traefik log ACME NXDOMAIN).
2. Rotar seed `Demo.2026`.
3. (Opcional) quitar `typescript.ignoreBuildErrors` del `next.config` en VPS cuando se limpien errores TS (`RealtimeDashboardPanel` refetch, etc.).

## Cómo abrir
1. `https://panel.experiencebt.com.mx` → **Control de accesos → Accesos**
2. Tras DNS: iframe `https://manager.demo.experiencebt.com.mx/embed/access`
3. Fallback botones Abrir hub / Escáner / Zonas / Informes

## No tocar
Cutover DNS `panel.` a Nest; apex/admin/demo; terror aparte; nexara ACME; `git reset --hard` / `clean` / `stash drop`
