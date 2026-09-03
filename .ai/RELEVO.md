# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Fases 0–7 + prep 8 en disco. `pnpm install` OK. Seeds terror (44×32) y demo FICTI en postgres local :5434. Corporate build verde. Falta dump DO, Hetzner `up` y cutover DNS.

## Hecho en este turno
- Integración agentes 4–8: corporate, middleware Host, clients admin API+UI, seed-demo, Elisa 410, Traefik preview, SlotPicker
- Fix `admin-preview`/`corporate` en host-routing; Dockerfile corporate `@experiencebt/corporate`
- `@registro/shared` → `workspace:*`; pnpm install 18 packages
- Migrate + `db:seed:terror` + `db:seed:demo-client` locales
- packages/database/.env → 127.0.0.1:5434/boletera (no tocar .env raíz del registro)

## A medias — CUIDADO
- 6 agentes en paralelo (build smoke, detheme pumpkin, API smoke local, Hetzner prep, dump-DO scripts, MP env/checklist).
- Worktree enorme sin commit. No pushear sin confirmar remoto Adam.
- Credenciales seed locales Terror.2026 / Demo.2026 — solo local.
- Dump gafetes DO bloqueado (llave). EVENTO-ELISA carpeta intacta.
- Hetzner: cero contenedores EBT; compose listo, no desplegado.
- Peer warnings Nest 11 vs bull/config 10; react-query vs React 19 — heredados de PUMPKIN.

## Siguiente paso
Integrar resultados de los 6 agentes; no fase 9 cutover sin orden explícita.

## No tocar
- `_brand_from_flask/`, docker-compose.yml registro, volúmenes DO, demo/panel live, EVENTO-ELISA-app, A records apex/admin
