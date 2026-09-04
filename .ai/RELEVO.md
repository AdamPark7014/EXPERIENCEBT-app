# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/pwa-ops-harden

## 3 líneas
PWA admin/taquilla endurecida para PDA: standalone + theme B/N, shortcut escáner/buscar, inputs ≥16px (sin zoom iOS), Wake Lock en sesión de scan + `Permissions-Policy: wake-lock=(self)`, install prompt rápido en ops. Listo para merge a main cuando Adam diga.

## Hecho
- `apps/admin` + `apps/taquilla` manifests: `display: standalone`, `theme_color`/`background` `#0a0a0a`, shortcuts a `/scanner` y `/buscar` (+ will-call).
- Viewport theme-color B/N (dark `#0a0a0a` / light `#ffffff`); `viewportFit: cover`.
- `KeepAwake` en `/scanner` (admin) y `/buscar` (taquilla); headers Next `wake-lock=(self)` — no quitar en Traefik.
- Inputs/select/textarea ≥16px (globals + scanner/buscar/willcall); InstallAppPrompt rápido (iOS A2HS / waiting BIP en PDA).
- SW precache `/scanner`, `/buscar`, `/willcall`; cache bump.

## A medias
- Por mergear / verificar: `event-personalize`, `surface-brand-hydrate`, access-* , `demo-access-*`, `scanner-*`, `taquilla-willcall-actions`, `entry-email-block`, `order-resend-edit-email`, `import-skip-elisa`, **esta rama `cursor/pwa-ops-harden`**.
- **Access control policy:** solo ops internos; promotor = reports-only.
- Adam: MP tokens + webhook + smoke; recreate api cuando toque.
- Nota: preferir un agente a la vez (hubo carreras de merges/WIP rescue).

## Siguiente
1. Merge `cursor/pwa-ops-harden` → main (cuando Adam pida).
2. Merges restantes `cursor/*` (RBAC access = internal-only).
3. Adam: MP tokens + webhook + smoke; DNS apex/admin/demo/panel **solo** con pedido explícito.
4. Verificar en Traefik que no haya `Permissions-Policy` que anule `wake-lock` en manager/taquilla.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
