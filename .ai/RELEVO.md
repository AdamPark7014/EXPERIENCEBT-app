# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-07
- **Rama:** main
- **HEAD:** `90dc6b3` — design: corporate apex v2 richer composition

## 3 líneas
Apex corporate v2 desplegado: hero asimétrico + SVG portal/venue, pilares con
iconos, “cómo operamos”, servicios/contacto alineados. Smoke apex/www/servicios/
contacto → **200**; `ebt-corporate` healthy. Disco VPS ~84 %.

## Qué dejó el turno anterior y sigue en pie

- Scripts API en imagen; launch-readiness en VPS.
- Bloqueos launch: MP token/webhook, Brevo/SMTP, cero SUPER_ADMIN.

## Hecho en este turno

### Commits
- `90dc6b3` — design: corporate apex v2 richer composition

### Visual (before → after)
- Hero vacío + outline BT → split editorial + plano SVG arquitectónico (portal, filas, metal, sheen ambient)
- Pilares = columnas de texto → iconos geométricos SVG + jerarquía
- Strip genérico → “cómo operamos” (infra propia / multi-tenant / acceso) + cierre institucional
- Header/footer y servicios/contacto alineados al mismo lenguaje

### Deploy Hetzner (solo corporate)
- Sync `apps/corporate/{app,components}` → `/opt/experiencebt/src/apps/corporate`
- Prune dangling (0B; disco ya ~82–84 %)
- `./docker/build.sh docker/corporate.Dockerfile experiencebt-corporate:latest` desde `/opt/experiencebt/src`
- `scripts/remote-recreate.sh corporate` → `ebt-corporate` healthy
- Smoke público **200**: apex, www, `/servicios`, `/contacto`

## A medias / siguiente

- Adam: secretos launch (MP, mail, PLATFORM_ADMIN_*) → seed SUPER_ADMIN.
- Asset fotográfico real de venue/escenario: el SVG cubre el vacío; una foto full-bleed lo llevaría al siguiente nivel.
- OG PNG aún del layout anterior.

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
- No tocar apps/web, API, Traefik/DNS.
