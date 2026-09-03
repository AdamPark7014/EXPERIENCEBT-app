# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Manager + taquilla + storefront ya con `data-brand=terror`, copy Casa del Terror y tokens B/N/plata (sin calabaza/naranja en chrome). Certs LE prod YR1/YR2. Falta apex corporativo, `admin.` plataforma, MP y dump DO.

## Hecho
- Admin: `html[data-brand=terror]` remapea `--bl-*` / shell a plata; LogoMark sin PumpkinMark; sidebar marca = Casa del Terror.
- Taquilla: `--accent`/`--warn` plata; hex naranja/oro en venta/corte/buscar → `var(--warn)` / `var(--muted)`.
- Imágenes `pumpkin-admin` + `pumpkin-taquilla` rebuild + load en Hetzner; containers recreados (healthy).
- Smoke: login manager/taquilla `data-brand=terror`, título Casa del Terror, 0× “Pumpkin Zone”; openssl YR1/YR2.
- `push-images-to-hetzner.ps1`: documentado pasar imágenes como lista comma (evitar que el 2º item robe `-SshKey`).

## A medias / falta vs pedido original
- Apex corporativo EXPERIENCEBT (negro/plata) — sigue Flask en DO. **No cutover.**
- `admin.` panel plataforma — sigue DO.
- Mercado Pago / venta real.
- Dump gafetes DO (sin llave SSH DO).
- Rebuild API limpia (quitar overlay `entrypoint-clean.sh` en VPS).
- Rotar credenciales seed (`admin@terror…` / `Terror.2026`).

## Siguiente
1. Adam: hard refresh (Ctrl+Shift+R) en manager + taquilla; si queda naranja, captura de pantalla de esa vista.
2. MP + rotar passwords.
3. Corporativo / `admin.` solo cuando Adam pida cutover.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
