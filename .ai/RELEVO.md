# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-07
- **Rama:** main
- **HEAD anterior:** `765d81e` (chore relevo api scripts image)

## 3 líneas
Rediseño visual del apex corporate (`apps/corporate`): hero sin wordmark
roto/clipping, atmósfera B/N/plata intensificada, contraste de copy, pilares
boletera/taquilla/acceso. Deploy Hetzner solo `corporate`. FICTI/demo sin tocar.

## Qué dejó el turno anterior y sigue en pie

- Scripts API en imagen (`b774a82` / `e4888ad`); launch-readiness en VPS.
- Bloqueos launch: MP token/webhook, Brevo/SMTP, cero SUPER_ADMIN.
- Hardening fase 9 + enrutación viva.

## Hecho en este turno

### Corporate home redesign
- Hero: `EXPERIENCE` + `BT` a escala contenida (sin clipping); headline lleva el mensaje.
- Atmósfera: mesh/grid + grain SVG + haz plata animado; muted/silver más legibles.
- Plano decorativo “BT” outline (no card); proof en 3 columnas hairline en desktop.
- Servicios/contacto: copy de intro con mejor contraste (mismas variables).

### Fuera de alcance (sin tocar)
- `demo.` / `panel.` DO, storefront terror, Nest API, Traefik/DNS.

## A medias / siguiente

- Adam: secretos launch (MP, mail, PLATFORM_ADMIN_*) → seed SUPER_ADMIN.
- Chrome `admin.terror` / `acceso.terror` parpadeo brand SSR.
- Disco VPS ~84 % — podar capas huérfanas con cuidado.
- Pulido residual corporate: foto/asset real de venue si Adam aporta; OG PNG sigue el layout anterior.

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
