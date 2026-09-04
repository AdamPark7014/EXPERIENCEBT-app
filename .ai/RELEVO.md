# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Adam corrigió: no cutover DNS de `panel.` a Nest. Terror aparte; demo+panel juntos. Embebimos control de accesos Nest (manager.demo) **dentro** del Flask panel vía iframe `/embed/access`. Cutover abortado (archivos restaurados a HEAD previo).

## Hecho (este turno)

### Abort cutover panel → Nest
- Revertidos cambios Traefik/docs/host-routing que apuntaban `panel.` a Hetzner.
- Compose sigue: Flask `panel.` en DO; Nest FICTI en `manager.demo` (+ CORS/Traefik ya cableados del turno anterior).

### Embed Nest (EXPERIENCEBT-app)
- `apps/admin/app/embed/access` — hub chrome-less
- `?embed=1` en scanner / access-zones / access/reports — sin sidebar Nest
- Middleware + next.config: `frame-ancestors` permite `panel.experiencebt.com.mx`
- postMessage `experiencebt-embed` / `ready`
- Docs: `docs/PANEL-ACCESS-EMBED.md`, MAPA + CHECKLIST actualizados

### Embed Flask (EVENTO-ELISA-app/panel — Adam lo nombró)
- Nav **Control de accesos → Accesos**
- Vista iframe + deep links a `NEST_ACCESS_BASE_URL` (default manager.demo)
- CSS/JS/app.py quirúrgicos

## A medias / blockers — Adam
1. **GoDaddy:** A `manager.demo.experiencebt.com.mx` → `5.78.215.109` (motor iframe; **no** mover panel.)
2. Rebuild/recreate `manager` en Hetzner con `/embed/*` (imagen anterior no tiene hub)
3. Redeploy `eventos_panel_web` en DO con templates Accesos
4. Rotar `Demo.2026`

## Cómo abrir (Adam)
1. `https://panel.experiencebt.com.mx` → **Accesos**
2. Login Nest en iframe: `admin@demo.experiencebt.com.mx` / `Demo.2026`
3. Fallback: botones Abrir hub / Escáner / Zonas / Informes

## Siguiente
1. DNS manager.demo + ACME
2. Deploy manager image + panel Flask
3. Smoke iframe desde panel

## No tocar
apex/admin/demo/**panel** DNS cutover a Nest; EVENTO-ELISA fuera de panel embed; nexara ACME; `git reset --hard` / `clean` / `stash drop`
