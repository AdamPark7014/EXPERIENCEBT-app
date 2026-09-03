# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Fase 8 REAL prep en Hetzner: `/opt/experiencebt` con compose + `.env.example` + `remote-up.sh`. Cero imágenes pumpkin/EBT en el VPS; Traefik prod ACME intacto. Scripts y docs en laptop; sin DNS cutover.

## Hecho en este turno
- `relevo salvar` del worktree enorme previo (commit rescate)
- Inspección Hetzner: df ~29G libres, sin pumpkin images, sin contenedores EBT, red `proxy` + traefik-main OK
- Creado local: `deploy/.env.example`, `deploy/scripts/push-to-hetzner.ps1`, `deploy/scripts/remote-up.sh`, `docs/DEPLOY-HETZNER-TERROR.md`
- Push al VPS: `/opt/experiencebt/{experiencebt-platform.yml,.env.example,README.md,scripts/remote-up.sh}`
- `remote-up.sh --dry-run` aborta correctamente por imágenes faltantes
- No se tocó GoDaddy, apex/admin/demo/panel, ni ACME Traefik

## A medias — CUIDADO
- Worktree fusión sigue enorme (ya rescatado en git); no pushear remoto sin OK Adam
- Imágenes no construidas; hace falta build laptop + `docker load` antes de `up`
- `.env` en VPS es plantilla con placeholders (prep); regenerar secretos reales antes de prod
- ACME staging aún no aplicado en traefik-main (Adam, antes del primer up)
- Dump gafetes DO sigue bloqueado (llave)
- Credenciales seed locales Terror.2026 / Demo.2026 — solo local

## Siguiente paso
1. Adam: build imágenes en laptop (`docker/build.ps1` → tags `pumpkin-*:latest`) + save/load al VPS
2. Adam: secretos reales en `/opt/experiencebt/.env`; staging CA en Traefik; luego `remote-up.sh`
3. Migraciones + seed terror en el stack (sesión aparte)
4. Fase 9 cutover apex — sesión propia; no DNS ahora

## No tocar
- `_brand_from_flask/`, docker-compose.yml registro, volúmenes DO, demo/panel live, EVENTO-ELISA-app
- A records apex/admin; hosts Traefik apex/admin/demo/panel
- `/opt/traefik` ACME a producción a ciegas
