# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/design-tokens-bnplata

## 3 líneas
Tokens de marca centralizados (negro / blanco / plateado) en `@boletera/ui` con `data-brand=experiencebt|terror|pumpkin`. Módulos de boletos/shell/taquilla heredan del root; Pumpkin queda legacy opt-in. Sin DNS / sin deploy.

## Hecho
- `packages/ui/src/styles/brands.scss` + `brands.ts`: remapeo `--bl-*`, `--shell-*`, `--pz-*` por `data-brand`.
- `theme.scss` importa brands; web + taquilla importan brands.scss en layout.
- `surface-brand`: id `experiencebt`; corporate / `admin.` → plata; slug vacío ya no cae a Pumpkin; slug pumpkin sigue naranja.
- Peores ofensores: boletos (sin hex naranja local), admin shell (gradiente/nav vía `--shell-*`), dashboard (deja de pisar `--bl-accent`), platform cream → zinc, taquilla/web globals agrupan terror+experiencebt.
- Pumpkin path intacto (`data-brand=pumpkin` + fallbacks :root).

## A medias / falta vs pedido original
- Apex corporativo / `admin.` DNS cutover — **no tocado**.
- Hex naranja sueltos en web (checkout, CartBar, SeatMapViewer, etc.) — quedan; heredan si usan `var(--accent)`.
- Mercado Pago / dump DO / rotar seed.

## Siguiente
1. Smoke local/manager: `data-brand=terror` → plata; slug pumpkin → naranja.
2. Opcional: barrer hex `#ff6a13` restantes en web → `var(--accent)`.
3. Cutover corporativo solo si Adam lo pide.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
