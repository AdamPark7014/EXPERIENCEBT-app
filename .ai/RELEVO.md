# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/storefront-terror-ux
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-storefront-ux`

## 3 líneas
Storefront Casa del Terror: hero marca-first (sin “2026” naranja dominante), CTAs “Elegir horario”, path de compra con pasos 1–2–3 + resumen de turno, SlotPicker/boletos/TicketPicker/Cart/Checkout/Header/Footer remapeados a B/N/plata vía `html[data-brand=terror]`. Sin cutover apex. Falta foto/video reales y MP.

## Hecho
- `event-config` terror: copy más compra-por-turno; atracciones sin residue “festival”.
- Home: brand `Casa del` + **Terror** como h1; tagline; meta 2-col móvil; CTAs “Elegir horario”; secciones experiencia/compra.
- `page.module.scss` terror: overrides de atracciones/tickets/notice/footer/meta (quitados naranjas residuales bajo brand).
- `/boletos`: tokens terror; pasos de compra; chip “Turno seleccionado”.
- `SlotPicker`: labels Fecha/Horario, scroll-snap móvil, haunt rojo → plata bajo terror.
- TicketPicker/CartBar/checkout/cart/SiteHeader/SiteFooter: CTAs y acentos plata bajo terror; nav terror = Horarios/Precios/Experiencia.

## A medias / falta vs pedido original
- Apex corporativo EXPERIENCEBT — **No cutover.**
- `admin.` plataforma — sigue DO.
- Mercado Pago / venta real (aviso “abre muy pronto” sigue en vivo).
- Fotografía / video / poster reales de Casa del Terror (hero sigue CSS-only).
- Dirección/mapa reales (mapsUrl genérico Puebla).
- Fechas/precios TODO confirmar operador.
- Dump gafetes DO; rebuild API limpia; rotar seed passwords.
- Worktree hermano `EXPERIENCEBT-app-taquilla-ux` (otra rama) — no mezclar.

## Siguiente
1. Adam: fotos/video reales → `public/` (rutas terror, no `/pumpkin/`) + dirección sede.
2. Deploy web image a Hetzner cuando Adam pida (rama `cursor/storefront-terror-ux`).
3. MP + rotar passwords.
4. Corporativo / `admin.` solo con cutover explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; main worktree mientras haya worktree aislado
