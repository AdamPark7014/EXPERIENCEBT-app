# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main (merge en curso: feature branches → main)

## 3 líneas
Merge paralelo en curso. Corporate landing + domain-align (.com.mx) ya en main.
Preferencia de conflictos: B/N/plata, hosts .com.mx, sin cutover apex/DNS.

## Hecho (este turno, parcial)
- Merge FF `feat/corporate-landing` → main.
- Merge `cursor/domain-align-com-mx` (conflictos corporate middleware/next.config resueltos: preview-only + .com.mx-first).

## A medias
- Resto de merges: design-tokens → manager/taquilla UX → buyer/storefront → mp → deploy → ia-panels → platform-admin → manager-ui-polish → nuevo-cliente.
- Skip WIP dirty: `cursor/event-personalize`, uncommitted en `cursor/surface-brand-hydrate`.

## Siguiente
Continuar merges en orden; cierre con `relevo.ps1 cerrar`.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; push origin salvo norma; deploy Hetzner solo si merge limpio y tiempo.
