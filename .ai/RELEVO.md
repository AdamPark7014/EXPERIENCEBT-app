# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/buyer-terror-p0
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-buyer-p0`

## 3 líneas
Buyer path (boletos/checkout/header/cart/tickets) remapeado a B/N/plata bajo `data-brand=terror`; checkout copia marca vía `resolveSurfaceBrand`. Worktree hermano storefront-ux ya en `b12cb37` — overlap alto de SCSS/header. Sin merge a main. Falta MP y assets reales.

## Hecho
- Ciudades SEO/header tenant-aware; MP statement descriptor por tenant (terror/pumpkin/EXPERIENCEBT).
- Terror tokens en boletos/checkout/CartBar/SiteHeader/TicketPicker (sin naranja Pumpkin hardcode).
- Checkout: accent via CSS vars; pay CTA plata; marca dinámica en fine print.
- SiteHeader terror-aware (nav/styles).
- Términos: marca tenant vía event-config (sin Pumpkin Zone hardcode).

## A medias / falta vs pedido original
- Apex corporativo EXPERIENCEBT — **No cutover.**
- Mercado Pago / venta real.
- Merge conflict risk vs `cursor/storefront-terror-ux` (mismos SCSS/header).
- Fotos/video reales; rotar seed passwords.

## Siguiente
1. Revisar overlap con storefront-ux antes de merge.
2. MP + assets cuando Adam pida.
3. No merge a main sin OK explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; main worktree; no push salvo pedido
