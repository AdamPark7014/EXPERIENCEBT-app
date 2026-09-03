# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Documentado LE staging aislado (`letsencrypt-staging`) + labels EBT en compose.
Traefik en Hetzner NO tocado. Builds Docker siguen a medias en paralelo.

## Hecho
- Inspección read-only `traefik-main`: ACME solo CLI en `/opt/traefik/docker-compose.yml`, resolver único `letsencrypt` (prod), storage `/acme.json`.
- Doc `docs/TRAEFIK-STAGING-EBT.md` (opción b preferred: resolver aparte + `acme-staging.json`).
- Local: 6 routers EBT → `tls.certresolver=letsencrypt-staging`; cross-refs en DEPLOY/README/remote-up/checklist.

## A medias — CUIDADO
- Build Docker pumpkin-* en laptop (no otro `build.ps1` paralelo).
- Resolver `letsencrypt-staging` **aún no** añadido en el VPS (falta OK de Adam + recreate Traefik).
- Dump DO bloqueado sin llave; sin `compose up` hasta imágenes + resolver.

## Siguiente paso
Adam aprueba flags staging en `/opt/traefik/docker-compose.yml` → recreate Traefik → tras ALL_OK imágenes: remote-up EBT.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; volúmenes DO; no reiniciar Traefik sin OK
