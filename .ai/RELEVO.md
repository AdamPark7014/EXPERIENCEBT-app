# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main
- **HEAD anterior:** `b774a82` (Dockerfile scripts COPY + checklist)

## 3 líneas
Empaqueté los scripts de operación del API en la imagen (`COPY` explícito a
`/app/scripts`), quité 469 deps espurias del `package.json` raíz (rompían
`pnpm install --frozen-lockfile` al rebuild), y desplegué solo `api` en
Hetzner para `launch-readiness` en prod. `demo.` / `panel.` (DO) sin tocar.

## Qué dejó el turno anterior y sigue en pie

- `1e07dbf` rescató: `create-platform-admin.cjs`, `launch-readiness.cjs`,
  checklist actualizado (Paso 0 + seed SUPER_ADMIN).
- Hardening fase 9 de claude-code (`6df3a70`): HSTS/sec headers, robots/sitemap,
  OG PNG, tipos admin + `ignoreBuildErrors` fuera, `allowedOrigins` para
  `admin.terror` / `acceso.terror`.
- Enrutación fase 9 viva (una imagen `pumpkin-admin`, cuatro superficies Host).

## Hecho en este turno

### `docker/api.Dockerfile`
Tras el overlay de `/deploy`, COPY explícito desde el stage `pruner`:

`apps/api/scripts` → `/app/scripts`

Así `docker exec ebt-api node /app/scripts/*.cjs` no depende de que `pnpm deploy`
incluya esa carpeta.

### `package.json` raíz
Tenía **469** `dependencies` flat (accepts, express, next…) que **no** están en
el importer `.` del `pnpm-lock.yaml` (solo 4 `devDependencies`). Eso hacía fallar
todo rebuild de `pumpkin-api` con `ERR_PNPM_OUTDATED_LOCKFILE`; los frontends
seguían “pasando” porque BuildKit reusaba capas CACHED. Limpiado para coincidir
con el lockfile.

### Checklist
Opener de `docs/CHECKLIST-VENTA-TERROR.md` menciona también `admin.terror` y
`acceso.terror` (ya estaban en la tabla; el DNS one-liner seguía corto).

### Launch-readiness AccessZone
Sin cambio: ya es **AVISO** (el escáner funciona sin zonas; solo falta aforo por
puerta). Medido contra `AccessService.assertZoneRequiredWhenCapacityExists`.

### Deploy Hetzner (solo api)
- Sync fuentes → `/opt/experiencebt/src`
- Rebuild `pumpkin-api:latest` + `remote-recreate.sh api`
- Verificación: `ls /app/scripts/`, `launch-readiness.cjs` (+ `--org terror`),
  health 200, `/api/docs` 404
- **No** se corrió `create-platform-admin.cjs` sin `PLATFORM_ADMIN_*` de Adam

## A medias / siguiente

- **Chrome de `admin.terror` / `acceso.terror` parpadea** (SSR vs hidratación de
  `useSurfaceBrand`). Resolver subtítulo desde `x-ebt-surface` en layout.
- `apps/web/tsconfig.tsbuildinfo` versionado → `git rm --cached` + `.gitignore`.
- P1: modelo `ScannerDevice` + heartbeat; throttle durable en Redis;
  `paymentsConfigured: false` hasta token MP en VPS.
- Disco Hetzner alto (~85 %): podar capas huérfanas con cuidado tras builds.
- Adam debe suministrar: `MP_ACCESS_TOKEN` / `MP_WEBHOOK_SECRET`, correo
  (Brevo o SMTP + `MAIL_FROM`), y `PLATFORM_ADMIN_EMAIL` +
  `PLATFORM_ADMIN_PASSWORD` para el seed SUPER_ADMIN. Cambiar passwords del
  seed terror (`Terror.2026` si corrió sin `SEED_PASSWORD`).

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI). Producción con registros diarios.
- No poner `frameDeny` ni `Permissions-Policy` en las superficies del admin
  (rompe el embed de `panel.` y el `KeepAwake` de las PDA).
- No añadir `includeSubDomains` al HSTS mientras `demo.`/`panel.` estén en DO.
- No reintroducir `manager.demo` / `corporate.` en el SAN de ACME sin registro A.
