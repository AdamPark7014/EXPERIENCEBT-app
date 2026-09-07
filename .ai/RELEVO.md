# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main
- **HEAD anterior:** `1e07dbf` (rescate WIP launch scripts)

## 3 líneas
Scripts de ops del API van en la imagen (`/app/scripts`), se limpió el
`package.json` raíz (469 deps espurias que rompían rebuild), y `ebt-api` en
Hetzner ya corre `launch-readiness`. Seed SUPER_ADMIN **no** corrido — faltan
secretos de Adam. `demo.` / `panel.` (DO) sin tocar.

## Qué dejó el turno anterior y sigue en pie

- `1e07dbf`: `create-platform-admin.cjs`, `launch-readiness.cjs`, checklist Paso 0.
- Hardening fase 9 (`6df3a70`): HSTS, robots/sitemap, OG PNG, tipos admin,
  `allowedOrigins` para `admin.terror` / `acceso.terror`.
- Enrutación fase 9 viva.

## Hecho en este turno

### Commits
- `b774a82` — COPY scripts en `docker/api.Dockerfile` + opener checklist
- `e4888ad` — strip 469 deps espurias del `package.json` raíz (lockfile match)

### `docker/api.Dockerfile`
Tras `/deploy`, COPY explícito desde `pruner`:
`apps/api/scripts` → `/app/scripts`.

### Checklist
Opener menciona `admin.terror` / `acceso.terror`. AccessZone en readiness ya era
**AVISO** (escáner funciona sin zonas) — sin cambio.

### Deploy Hetzner (solo api) — verificado
- Sync → `/opt/experiencebt/src` (Dockerfile, scripts, `package.json` limpio)
- Build `pumpkin-api:latest` OK; `remote-recreate.sh api` OK
- `docker exec ebt-api ls /app/scripts/` → 5 `.cjs` (boletera owner)
- Health público **200**; `/api/docs` **404**; `paymentsConfigured: false`
- `launch-readiness` corrido (all + `--org terror`)
- **No** se corrió `create-platform-admin.cjs` (`PLATFORM_ADMIN_*` vacíos)

### Launch-readiness BLOQUEA (terror / plataforma)
1. `MP_ACCESS_TOKEN` vacío
2. `MP_WEBHOOK_SECRET` vacío
3. Sin Brevo ni SMTP
4. Cero `SUPER_ADMIN` activos

AVISOS terror: sin logo, sin supportEmail, sin AccessZone (aforo), recinto sin
coords. (MAIL_FROM/SMTP_FROM y MP_STATEMENT sí están SET; JWT/QR secrets OK.)

## A medias / siguiente

- Adam: meter MP token + webhook secret, Brevo/SMTP, y
  `PLATFORM_ADMIN_EMAIL` + `PLATFORM_ADMIN_PASSWORD` → recrear api → seed.
- Cambiar passwords seed terror si aún es `Terror.2026`.
- Chrome `admin.terror` / `acceso.terror` parpadea (SSR vs `useSurfaceBrand`).
- `apps/web/tsconfig.tsbuildinfo` versionado.
- P1: ScannerDevice + heartbeat; throttle Redis.
- Disco VPS ~84 % — podar capas huérfanas con cuidado.

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
