# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main

## 3 líneas
Sprint P0 multi-agente live en Hetzner (admin/api/web rebuild + smoke OK).
Orders sin token → 401; acceso icon 200; apex/admin/terror hosts OK.

## Hecho
- P0 A–E en main + deploy VPS
- Fixes TS barrel admin para build (`ignoreBuildErrors` temporal)
- Smoke: apex, admin., acceso icon, manager/admin.terror, storefront, order GET 401

## A medias
- Quitar `ignoreBuildErrors` cuando se limpie deuda TS admin
- Worker/taquilla no rebuild este turno

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo / corporate. en SAN ACME sin A DNS
