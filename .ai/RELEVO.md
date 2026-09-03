# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-03
- **Rama:** main

## 3 líneas
Branding Casa del Terror en manager/taquilla/web live (`.com.mx`). Shared `surface-brand`. Cert sigue staging. Falta flip LE prod, MP, rotar seed, dump DO, rebuild API limpia.

## Hecho
- `@boletera/shared` `surface-brand` (terror vs pumpkin por Host / `NEXT_PUBLIC_EVENT_SLUG`).
- Admin login/shell/metadata + taquilla login/print/corte/manifest + web rebuild con slug terror.
- Imágenes admin/taquilla/web empujadas; titles smoke: **Casa del Terror · Panel/Taquilla** / storefront OK; sin literal PUMPKIN.
- Login manager: wordmark CASA DEL TERROR, CTA plata (data-brand=terror).

## A medias
- Cert LE staging (“No es seguro” en Chrome) — flip a `letsencrypt` prod pendiente.
- API imagen VPS aún con patch overlay; rebuild limpia pendiente.
- Health `payments: BANORTE` vs compose MP — revisar.
- Seed passwords default; dump DO sin llave.

## Siguiente
1. Flip certresolver EBT → prod (Adam OK).
2. Rebuild+push API; MP tokens; rotar `Terror.2026`.
3. No cutover apex/admin.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; Traefik `letsencrypt` de nexara
