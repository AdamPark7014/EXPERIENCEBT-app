# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Adam abrió `panel.experiencebt.com.mx` (badge “Interno admin”) y pensó que faltaban las funciones Nest. Es el Flask FICTI de registros — superficie equivocada. Ops Nest viven en `manager.terror` / `taquilla.terror`; plataforma sin URL pública.

## Hecho (este turno)

### Veredicto
- **Sí, panel incorrecto** para accesos/gafetes Nest/plataforma.
- Badge “Interno admin” = modo sesión Flask FICTI (stats + Excel), no SUPER_ADMIN ni manager Nest.
- Código Flask de `panel.` **no está en este repo** → no se pueden meter nav links en el HTML live sin cutover o editar DO a mano (no hecho).

### Docs + UX Nest
- `docs/MAPA-PANELES.md` — feature→URL checklist.
- `docs/CHECKLIST-VENTA-TERROR.md` + `deploy/README.md` — aclaran panel Flask vs manager Nest.
- `OpsSurfaceStrip` en dashboard manager: atajos a scanner / mobile / zonas / informes / órdenes / taquilla.

### No hecho (a propósito)
- Sin cutover `panel.` / `demo.` / `admin.` / apex.
- Sin pelear el build Hetzner en vuelo (`48e3ec9e…`).
- No reescribir Flask FICTI en Nest.

## A medias / blockers
- Admin plataforma: cutover `admin.` **o** A `admin-preview` + Traefik (Adam por nombre).
- Parity FICTI Nest en `panel.` requiere cutover DNS (fase 9).
- MP tokens; deploy imágenes access/email; rotar seed.

## Siguiente
1. Adam usa **manager.terror…** + **taquilla.terror…** para las funciones pedidas.
2. Si quiere plataforma ya: nombrar **admin-preview** o **cutover admin.**
3. Si quiere esas mismas funciones *dentro* de `panel.`: nombrar **cutover panel./demo.**

## No tocar
apex/admin/demo/panel DNS cutover; EVENTO-ELISA; nexara ACME; `git reset --hard` / `clean` / `stash drop`
