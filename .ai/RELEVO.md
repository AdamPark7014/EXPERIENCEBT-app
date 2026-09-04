# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Adam quiere ops Nest también para FICTI (evento distinto de terror). Se cableó `manager.demo` en Traefik + seed org `demo` en Hetzner; Flask `panel.` intacto. Falta A record GoDaddy para HTTPS público.

## Hecho (este turno)

### Tenant FICTI / demo
- Org slug **`demo`** · brand FICTI / Tech Capital
- Event `demo-acreditacion` SCHEDULED · zonas Acreditación + VIP
- Users: `admin@demo.experiencebt.com.mx` (**ADMIN** ops) + `promotor@demo.experiencebt.com.mx` (**PROMOTER** informes)
- Password seed default **`Demo.2026`** — **ROTAR**
- TenantTheme brand fields + migrations pendientes aplicadas en Hetzner (accentColor, gateLabels, ENTRY/EXIT, etc.)

### Traefik / compose (sin cutover panel./demo./admin./apex)
- `manager.demo.experiencebt.com.mx` → mismo contenedor `manager` + `/api`
- CORS incluye manager.demo
- Flask `panel.` / `demo.` siguen en DO `147.182.128.128`

### Smoke (sin DNS público aún)
- Login ADMIN OK (vía API manager.terror host; mismo API)
- `GET …/venues/:id/access-zones` → Acreditación + VIP
- `GET /api/v1/tenant/current` Host `manager.demo` → slug `demo`
- HTTPS público `manager.demo` → **TLS unrecognized name** hasta A record + ACME

### Docs
- `docs/MAPA-PANELES.md`, `IMPORT-DEMO.md`, `CHECKLIST-VENTA-TERROR.md`, `deploy/README.md`

### No hecho / fallido
- Rebuild `pumpkin-admin` en server falló (scanner type mismatches en `/opt/experiencebt/src` de otro agente: flipDirection/massive/dataBrand). Imagen manager actual sigue; Host demo muestra `data-brand=pumpkin` hasta rebuild limpio.
- Link dentro de Flask Interno admin: HTML no está en este repo.
- Sin taquilla.demo (FICTI sin inventario Nest).

## A medias / blockers — Adam
1. **GoDaddy:** crear A `manager.demo.experiencebt.com.mx` → `5.78.215.109` (host nuevo; no mueve panel.)
2. Tras DNS: esperar ACME; smoke `https://manager.demo.experiencebt.com.mx/login`
3. Rotar `Demo.2026`
4. Opcional: rebuild admin limpio cuando src server esté consistente (o Docker local)

## Siguiente
1. Adam crea A record → URL FICTI Nest viva
2. Login `admin@demo…` en manager.demo → escáner/zonas/informes/órdenes
3. Flask panel. sigue para Excel/registros

## No tocar
apex/admin/demo/panel DNS cutover; EVENTO-ELISA; nexara ACME; `git reset --hard` / `clean` / `stash drop`
