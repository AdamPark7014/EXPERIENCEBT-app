# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Traefik ya tiene `letsencrypt-staging` (prod intacto). api+worker imágenes OK; web/admin/taquilla reconstruyendo. `.env` Hetzner listo. Push imágenes pendiente de ALL_OK.

## Hecho
- Resolver LE staging en `/opt/traefik` (backup compose).
- Compose EBT empujado (7 refs staging).
- `deploy/scripts/push-images-to-hetzner.ps1`
- pumpkin-api + pumpkin-worker built.

## A medias
- Build web→admin→taquilla en curso (768001).
- Dump DO: solo llave Hetzner en disco hasta ahora.

## Siguiente
ALL_OK → push-images → remote-up.sh → smoke HTTPS terror (cert staging).

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA
