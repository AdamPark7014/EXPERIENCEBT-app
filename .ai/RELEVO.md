# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** feat/corporate-landing

## 3 líneas
Landing corporativa EXPERIENCEBT B/N/plata endurecida en `apps/corporate` (hero brand-first, Syne + Instrument Sans). Compose sigue solo en `corporate.experiencebt.com.mx` con profile `preview` — sin cutover apex/admin/demo/panel. Preview local `:3010` o Hetzner tras A record + imagen.

## Hecho
- Pulido visual `apps/corporate`: hero una composición, atmósfera plata, motion, páginas servicios/contacto alineadas.
- CTA cartelera → `https://terror.experiencebt.com.mx`.
- `next.config` origins: `corporate.*.com[.mx]` + localhost:3010.
- Comentarios compose/README/DEPLOY: host preview `.com.mx` explícito; prohibido apex/www/admin/demo/panel.
- Build `pnpm --filter @experiencebt/corporate` OK.

## A medias / falta vs pedido original
- Apex corporativo cutover (sigue Flask en DO). **No cutover.**
- A record `corporate.experiencebt.com.mx` → Hetzner (Adam) si se quiere preview remoto.
- Imagen `experiencebt-corporate:latest` build+push a Hetzner + `remote-up.sh --preview`.
- `admin.` panel plataforma — sigue DO.
- Mercado Pago / venta real; dump DO; rebuild API limpia; rotar seed passwords.

## Siguiente
1. Adam: `pnpm --filter @experiencebt/corporate dev` (local) o DNS A solo `corporate.` + build imagen + `--profile preview`.
2. Cutover apex/www solo cuando Adam lo pida por nombre.
3. MP + rotar passwords cuando toque.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
