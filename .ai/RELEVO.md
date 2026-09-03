# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Builds Docker pumpkin-* en curso (laptop). En paralelo: .env Hetzner, resolver LE staging aislado, búsqueda llave DO. Sin cutover apex.

## Hecho
- Oleada anterior integrada; `relevo salvar` del RELEVO.
- Arrancado build secuencial api→worker→web→admin→taquilla (log `deploy/build-images.log`).

## A medias — CUIDADO
- Build Docker largo; no correr otro `build.ps1` en paralelo (compiten por `.dockerignore`).
- Solo existe llave Hetzner en `.ssh`; dump DO sigue bloqueado hasta otra llave.
- No `compose up` hasta imágenes + staging resolver.

## Siguiente paso
Tras ALL_OK: save|scp|load → remote-up con certresolver staging EBT-only.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; volúmenes DO
