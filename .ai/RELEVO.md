# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/manager-terror-ux
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-manager-ux`

## 3 líneas
Follow-up a `82de268`: cream Pumpkin hardcode en módulos manager secundarios → tokens (`--bl-*` / `--border` / `--surface-sunken`). Bajo `data-brand=terror` queda B/N/plata; Pumpkin conserva crema vía fallbacks. Shell `#ffb454` solo como default de `--shell-candle` (ya remapeado).

## Hecho (esta rama)
### Turno anterior (`82de268`)
- Shell/login/dashboard/reports + theme/PWA keys por brand.

### Este turno
- Token blocks → `var(--bl-*)` con fallback crema: `events`, `event-hub`, `channels`, `branding`, `payments`.
- Hardcode → `var(--border|--surface|--surface-sunken|--bg|--muted|--text)`: `orders` (shimmer), `staff`, `payouts`, `audit`, `organization`.
- Warm ink `#443a34` / warning gold → tokens donde tocaba.
- `#ffb454`: solo `shell --shell-candle` + InstallAppPrompt Pumpkin default (terror override ya existía). Sin misses.

## A medias / falta
- Apex corporativo / `admin.` plataforma — **No cutover.**
- MP + rotar passwords seed.
- Merge a main + rebuild `pumpkin-admin` (Adam pide deploy).
- Hermano: `cursor/taquilla-terror-ux` (paralelo; merge order: manager primero).

## Siguiente
1. Merge conceptual: rebase/merge esta rama sobre main tras revisar; taquilla-ux después si hay overlap.
2. Adam: hard refresh manager; órdenes/eventos/staff/settings sin crema bajo terror.
3. Deploy solo cuando Adam lo pida.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; rotar secrets en commits
