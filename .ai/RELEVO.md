# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/storefront-terror-ux
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-storefront-ux`

## 3 líneas
Storefront terror reforzado: hero B/N/plata con mist+grain, tipografía metálica en TERROR, CTA “Reservar turno”. Compra por turno más premium en móvil (pasos activos, chip sticky, slots grandes). Path buyer cart/checkout/CartBar/HoldCountdown sin naranja residual. **Deploy necesita rebuild web.**

## Hecho
- Hero terror: atmósfera noir (viñeta + grain SVG), sheen plata en **TERROR**, “Casa del” script, primer viewport móvil sin intro, CTA metálico.
- Copy: tagline/intro cortos; CTAs home/tiers/header → “Reservar turno”.
- `/boletos`: título “Tu turno”; pasos 1–2–3 con estado activo/done; chip sticky “Tu turno”.
- SlotPicker terror: fechas/horas más grandes, selección plata metálica.
- TicketPicker: barra fija móvil con borde/plata; CTA uppercase.
- Buyer path: cart/checkout fondos sin radial naranja; PaymentReturnWatcher + HoldCountdown urgent → plata; CartBar cream→plata.
- Sin assets `/pumpkin` ni fotos inventadas.

## A medias / falta vs pedido original
- Apex corporativo EXPERIENCEBT — **No cutover.**
- `admin.` plataforma — sigue DO.
- Mercado Pago / venta real (aviso “abre muy pronto” sigue en vivo).
- Fotografía / video / poster reales de Casa del Terror (hero sigue CSS-only).
- Dirección/mapa reales (mapsUrl genérico Puebla).
- Fechas/precios TODO confirmar operador.
- Dump gafetes DO; rebuild API limpia; rotar seed passwords.

## Siguiente
1. **Deploy:** rebuild imagen `web` + reload en Hetzner (rama `cursor/storefront-terror-ux`) — sin rebuild no se ve en prod.
2. Adam: fotos/video reales → `public/` (rutas terror, no `/pumpkin/`) + dirección sede.
3. MP + rotar passwords.
4. Corporativo / `admin.` solo con cutover explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; main worktree mientras haya worktree aislado
