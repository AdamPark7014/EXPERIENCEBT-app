# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Storefront terror ya **sin video/naranja Pumpkin** (hero atmósfera B/N/plata). Certs LE **prod** (YR1/YR2) en terror/taquilla/manager. Falta apex/admin cutover, MP, dump DO, UI manager/taquilla aún genérica PUMPKIN-shell.

## Hecho
- Web: `data-brand=terror`, hero sin `/pumpkin/*.mp4`, wordmark Casa del / Terror, tokens plata.
- Compose: certresolver `letsencrypt` prod; API router `tls=true` (sin certresolver multi-host — evita race ACME).
- Quitado cert terror de `acme-staging.json` (backup en VPS); emitidos prod.
- Smoke: storefront HTML sin Pumpkin Zone / sin `/pumpkin/`; openssl issuer YR1/YR2.

## A medias / falta vs pedido original
- Apex corporativo EXPERIENCEBT (negro/plata) — sigue Flask en DO.
- `admin.` plataforma — sigue DO.
- Manager/taquilla: copy Casa del Terror OK, pero shell/layout siguen siendo el admin Pumpkin (naranja en otras pantallas post-login).
- Mercado Pago / venta real.
- Dump gafetes DO (sin llave).
- Rebuild API limpia (overlay entrypoint).
- Credenciales seed default.

## Siguiente
1. Adam: hard refresh + decir qué pantalla sigue “Pumpkin” (login vs home vs dashboard).
2. Tema B/N/plata en shell admin/taquilla post-login.
3. MP + rotar passwords. No cutover apex sin pedir.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
