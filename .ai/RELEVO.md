# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Stack EBT **live en Hetzner** sobre **`.com.mx`** (no `.com`). Smoke HTTPS 200 + cert LE staging. Seed terror 44×32. Falta rebuild API limpia, flip certs a prod, MP, passwords seed, dump DO.

## Hecho
- Imágenes pumpkin-* cargadas; `remote-up` OK (db/redis/api/web/manager/taquilla/worker).
- Bugs de boot: `DATABASE_URL` con password URL-encoded; API sin `/app/.env.local` (patch en VPS + `load-env` prod guard en repo).
- `prisma migrate deploy` + `seed-terror` (1408 boletos).
- Traefik labels corregidos a `*.experiencebt.com.mx` (DNS real; `.com` = NXDOMAIN).
- Smoke: health/tenant/web/taquilla/manager → **200**; storefront title Casa del Terror; cert `(STAGING) Dastardly Durum YR1`.
- Docs: `PLATAFORMA.md` mapa DNS aclara `.com.mx`; compose/env.example; `push-images` sin gzip.

## A medias
- Imagen `pumpkin-api` en VPS = patch overlay (entrypoint-clean); falta rebuild+push con Dockerfile/`load-env` del repo.
- Títulos taquilla/manager siguen “Pumpkin Zone” (branding).
- Health API reporta `payments: BANORTE` pese a compose MP — revisar env efectivo.
- Credenciales seed default (`Terror.2026` / PIN `4826`) — **cambiar** antes de venta.
- Dump DO: sin llave SSH DO.
- Web/admin/taquilla buildadas con `NEXT_PUBLIC_*` en `.com` (same-origin mitiga; conviene rebuild `.com.mx`).

## Siguiente
1. Rebuild+push `pumpkin-api` (y opcional frontends `.com.mx`).
2. Flip EBT `certresolver` → `letsencrypt` (prod) tras smoke OK.
3. MP tokens + checklist venta; rotar passwords seed.
4. Adam: llave DO → dump gafetes. **No** cutover apex/admin.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; Traefik resolver `letsencrypt` prod de nexara
