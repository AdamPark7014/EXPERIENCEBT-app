# Insumos del modelo de página con IA (datos de prueba, sin secretos)

Tomados de producción el 14-12-2026 ~03:20 UTC.

- `storefront-<cliente>.json`: respuesta pública de `GET /api/v1/tenant/storefront-page?slug=<cliente>`
  (la misma que lee la web en `apps/web/lib/tenant-page.ts`). Sin tokens ni datos personales.
  - **pruebapayasos trae `page: null`**: no hay ficha publicada para su evento actual
    (`pruebapayasos-2027-08-30-1500-g9cm`); la web pinta el respaldo `basicPage()`. La página que Adam ve como
    «chafa» es ese respaldo, no una ficha de la IA.
- `<cliente>-<ancho>.png`: captura de página completa en producción (Chrome, sin caché, movimiento reducido),
  cuantizada a ≤ 400 KB. prueba-noche-1366 se reescaló a 840 px de ancho para caber.
