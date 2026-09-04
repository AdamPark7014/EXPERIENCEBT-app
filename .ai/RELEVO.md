# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/buyer-terror-ff6a13
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-buyer-ff6a13`

## 3 líneas
Buyer path terror sin naranja residual: remaps `html[data-brand=terror]` en boletos/checkout/cart/CartBar/header/TicketPicker + HoldCountdown/PaymentReturnWatcher (faltaban en buyer-p0). MP statement por slug. Base = main post taquilla merge. **No mergeado a main** (main tenía merge a medias UU — no tocado).

## Hecho
- Port quirúrgico desde `cursor/buyer-terror-p0` + leftovers storefront HoldCountdown/PaymentReturnWatcher/cart.
- CartBar terror: panel cream→plata + CTAs.
- SiteHeader: Host → surface-brand (no empty→Pumpkin); CTA/nav plata.
- `MP_STATEMENT` default: terror→CASA DEL TERROR; pumpkin→PUMPKIN ZONE; else EXPERIENCEBT.

## A medias / falta
- Merge a main: coordinar — main worktree tenía merge conflict UU en RELEVO + payments (otro agente).
- Overlap con `cursor/buyer-terror-p0` / `cursor/storefront-terror-ux` — preferir esta rama como consolidada buyer orange.
- Rebuild web image Hetzner (no deploy este turno).
- Apex/`admin.` cutover — **no**.

## Siguiente
1. Adam: resolver o abortar merge stuck en main worktree (UU).
2. Merge `cursor/buyer-terror-ff6a13` → main cuando limpio.
3. Rebuild+redeploy web; hard refresh terror.experiencebt.com.mx/boletos.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; main merge UU sin Adam
