# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-07
- **Rama:** main
- **HEAD:** `3fe080a` — design: corporate apex home redesign

## 3 líneas
Apex corporate rediseñado y desplegado en Hetzner (`ebt-corporate` healthy).
Smoke `experiencebt.com.mx` / www / servicios / contacto → **200**. FICTI,
storefront terror y API sin tocar. Disco VPS ~87 %.

## Qué dejó el turno anterior y sigue en pie

- Scripts API en imagen; launch-readiness en VPS.
- Bloqueos launch: MP token/webhook, Brevo/SMTP, cero SUPER_ADMIN.

## Hecho en este turno

### Commits
- `3fe080a` — redesign home + atmósfera + contraste; servicios/contacto alineados

### Visual (before → after)
- Wordmark gigante clipado “EXPERIENCEE” → `EXPERIENCE`+`BT` contenido + headline
- Fondo casi plano → grid + grain + haz plata + radiantes
- Lead gris bajo contraste → plata legible
- Proof: lista hairline → 3 columnas en desktop (boletera / taquilla / acceso)

### Deploy Hetzner (solo corporate)
- Sync CSS/TSX → `/opt/experiencebt/src/apps/corporate`
- `./docker/build.sh docker/corporate.Dockerfile experiencebt-corporate:latest`
- `remote-recreate.sh corporate` → `ebt-corporate` healthy
- Smoke público 200 en apex, www, /servicios, /contacto

## A medias / siguiente

- Adam: secretos launch (MP, mail, PLATFORM_ADMIN_*) → seed SUPER_ADMIN.
- Disco VPS ~87 % — podar capas huérfanas con cuidado.
- Pulido residual: foto/asset real de venue si Adam aporta; OG PNG aún del layout anterior; mark “BT” outline es CSS, no foto.

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
