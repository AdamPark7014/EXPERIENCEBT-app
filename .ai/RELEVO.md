# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/demo-access-hub-rbac (fix sobre f612a6e / demo-access-hub)

## 3 líneas
**Policy Adam:** Control de accesos (escáner/zonas/dispositivos/gate) = solo ops internos (ADMIN/SUPER_ADMIN/SCANNER). PROMOTER e organizador DEMO = solo informes + descarga CSV en `/access/reports`. f612a6e metió ops al organizador; corregido con audience RBAC + redirect.

## Hecho
- Nav `audience`: `access_ops` vs `access_reports`; PROMOTER ve “Informes de acceso”, no Escáner/Zonas/Dispositivos.
- Shell + cmdk filtran por rol; PlatformShell redirige PROMOTER fuera de paths ops → `/access/reports` (toast).
- Middleware best-effort cookie JWT: mismo bounce en manager.terror / manager.demo.
- Página read-only `/access/reports` (KPIs + CSV). Hub `/access` solo ops.
- Brand FICTI demo B/N/plata se mantiene; **sin cutover DNS**.

## A medias
- API RBAC ticket:scan / zone mutations: siblings `access-scan-auth` / `access-promoter-rbac` (eee10f9e).
- Nav split paralelo en `access-promoter-rbac` (e94099ab) — alinear al merge.
- Reportes más ricos: sibling `access-analytics-reports`.

## Siguiente
1. Merge esta rama (o cherry-pick sobre `cursor/demo-access-hub`) antes de publicar demo organizer.
2. Coordinar merge con access-promoter-rbac + scan-auth.
3. No DNS cutover apex/admin/demo/panel.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
