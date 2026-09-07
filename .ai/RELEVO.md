# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-07
- **Rama:** main
- **HEAD:** (cerrar actualiza) — design: corporate apex v2 richer composition

## 3 líneas
Apex corporate v2: hero asimétrico con plano SVG (portal/venue + monograma BT),
pilares con iconos geométricos, strip “cómo operamos”, servicios/contacto alineados.
Pendiente deploy Hetzner + smoke; foto real de venue sigue siendo upgrade opcional.

## Qué dejó el turno anterior y sigue en pie

- Scripts API en imagen; launch-readiness en VPS.
- Bloqueos launch: MP token/webhook, Brevo/SMTP, cero SUPER_ADMIN.
- Disco VPS ~87 % — podar dangling antes de rebuild si hace falta.

## Hecho en este turno

### Commits
- (cerrar) design: corporate apex v2 richer composition

### Visual (before → after)
- Hero vacío + outline BT → split copy + plano SVG arquitectónico (portal, filas, metal, sheen)
- Pilares = 3 columnas de texto → iconos SVG + jerarquía fuerte
- Strip genérico “casa” → sección “cómo operamos” (infra propia / multi-tenant / acceso) + cierre institucional
- Header/footer y páginas servicios/contacto alineados al mismo lenguaje B/N/plata

### Deploy Hetzner (solo corporate)
- Pendiente al cierre: sync → prune si disco tight → build → recreate → smoke 200

## A medias / siguiente

- Adam: secretos launch (MP, mail, PLATFORM_ADMIN_*) → seed SUPER_ADMIN.
- Disco VPS ~87 % — prune dangling images con cuidado antes de rebuild.
- Asset fotográfico real de venue/escenario si Adam aporta (SVG actual cubre vacío, no sustituye foto).
- OG PNG aún del layout anterior.

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
- No tocar apps/web, API, Traefik/DNS en este turno.
