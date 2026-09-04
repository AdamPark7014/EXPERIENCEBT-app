# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/taquilla-terror-ux

## 3 líneas
Taquilla: tokens B/N/plata ampliados (`--accent-rgb`, cream/CTA/banner/seat-held) + hex Pumpkin remapeados a vars. CTAs POS (Cobrar, Cambio, Corte, Buscar, Willcall) con jerarquía más clara. Pumpkin sigue en `:root` cuando `data-brand != terror`. Sin deploy / DNS.

## Hecho
- `globals.scss`: tokens nuevos + override terror (plata/noir) sin romper defaults Pumpkin.
- SCSS venta/corte/buscar/willcall/home/PosShell/OfflineBanner/etc.: hex naranja/crema/ámbar → `var(...)` / `rgba(var(--*-rgb), …)`.
- UX: Cobrar/sticky = `--accent`; Cambio más legible; Corte home con clase `.corte`; closeBtn/modeActive con CTA accent; willcall primary usa `--accent-fg`.
- PosSeatMap: held/premium/stairs leen `--seat-held` / `--accent-rgb`.

## A medias / falta vs pedido original
- Apex corporativo / `admin.` / MP / dump DO / rebuild API limpia / rotar seed — sin cambio este turno.
- Deploy taquilla a Hetzner **no** hecho (solo rama worktree).
- Seat-map heat/egress pink/green y comentarios/SW cache `pumpkin-*` quedan (no chrome de marca).

## Siguiente
1. Adam: review visual en worktree o merge → rebuild `pumpkin-taquilla` + load Hetzner.
2. Hard refresh taquilla.terror…; si queda naranja, captura.
3. MP + rotar passwords cuando Adam pida.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
