# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Adam abrió `admin.experiencebt.com.mx` y vio el formulario Flask de registro (DO), no el admin interno. El único admin vivo es `manager.terror…` (organizador). Plataforma SUPER_ADMIN no tiene URL pública hoy.

## Hecho (este turno)

### Dónde está cada admin (verificado DNS + curl)
| Superficie | URL hoy | Qué sirve |
|------------|---------|-----------|
| Organizador terror | `https://manager.terror.experiencebt.com.mx` → Hetzner `5.78.215.109` | `apps/admin` / `ebt-manager` — “Casa del Terror · Panel” |
| Admin plataforma (SUPER_ADMIN) | **Ninguna** | Código + surface `platform_admin` listos; Traefik `admin-preview` comentado; host NXDOMAIN |
| `admin.experiencebt.com.mx` | DO `147.182.128.128` nginx/Flask | “Formulario de registro” (mismo HTML que apex). Cert CN=`experiencebt.com.mx` SAN apex+www → Chrome “No es seguro” |
| FICTI ops legacy | `panel.experiencebt.com.mx` (DO) | Login “Panel de control” registros — no es plataforma EBT |
| `admin.terror…` / `admin-preview…` | NXDOMAIN | Esperado |

### Por qué el form en admin.
DNS A de `admin.` sigue en DigitalOcean (fase 9 sin cutover). El droplet sirve Flask gafetes en todos los vhosts sin cert propio para `admin.`. Hetzner **no** enruta `Host(admin.experiencebt.com.mx)` a propósito.

### Docs
- `docs/CHECKLIST-VENTA-TERROR.md` — tabla “Dónde está cada admin”.
- `deploy/README.md` — aclaración manager vs admin Flask vs admin-preview NXDOMAIN.

### No hecho (a propósito)
- **Sin cutover** de `admin.` / apex / demo / panel.
- No se descomentaron labels Traefik ni se creó A de `admin-preview`.

## A medias / blockers
- Admin plataforma solo sale a producción tras: (a) cutover `admin.`→Hetzner que Adam nombre, **o** (b) A `admin-preview`→`5.78.215.109` + uncomment Traefik + ACME.
- MP tokens vacíos; deploy imágenes access/email pendiente; credenciales seed rotar.

## Siguiente
1. Adam usa **manager.terror…** para ops terror.
2. Si quiere ver admin plataforma ya: aprobar por nombre **cutover `admin.`** **o** solo **`admin-preview` A + Traefik**.
3. MP tokens cuando toque venta online.

## No tocar
apex/admin/demo/panel DNS cutover; EVENTO-ELISA; nexara ACME; `git reset --hard` / `clean` / `stash drop`
