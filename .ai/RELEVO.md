# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/manager-terror-ux
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-manager-ux`

## 3 líneas
Pulido manager terror B/N/plata: shell candle/fav/glow → CSS vars remapeadas; login terror neutraliza crema/peach; dashboard+reports+globals tokens fríos; theme/PWA keys por `data-brand`. Pumpkin path intacto (defaults naranja). Cream hardcode sigue en orders/events/staff/settings secundarios.

## Hecho (esta rama)
- `shell.module.scss`: `--shell-candle` / `--shell-fav` / `--shell-sidebar-glow` / `--shell-ink-soft`; terror → plata; activos ya no `#ffb454`.
- `login.module.scss`: bloque terror ampliado (inputs, remember, SSO, stats cream → cool).
- `globals.scss` + `dashboard.module.scss`: más `--bl-*` / warning / viz fríos bajo `data-brand=terror`.
- `reports.module.scss`: bordes/sunken vía `var(--border|--surface-sunken|--muted)`.
- Theme: `terror.admin.theme` vs `pumpkin.admin.theme` (layout boot + `storage.ts`).
- PWA: dismiss key por brand; `sw.js` cache `admin-shell-v3`; Install prompt brand-aware SCSS.
- Nav keywords: `casa del terror` + mantiene `pumpkin zone`.

## A medias / falta
- Cream hardcode `#fbf7f1`/`#f3ece2`/`#e6dccf` en orders, events, staff, channels, payouts, audit, settings/* (no tocados este turno).
- Apex corporativo / `admin.` plataforma — **No cutover.**
- MP + rotar passwords seed.
- Hermano: `cursor/taquilla-terror-ux` en worktree taquilla-ux (paralelo).

## Siguiente
1. Merge order sugerido: primero `cursor/manager-terror-ux`, luego `cursor/taquilla-terror-ux` (si hay), rebuild `pumpkin-admin` + deploy manager.
2. Adam: hard refresh manager.terror…; capturar si queda naranja en órdenes/evento/staff.
3. PR follow-up: remap cream modules secundarios a `var(--border|--surface-sunken)`.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; rotar secrets en commits
