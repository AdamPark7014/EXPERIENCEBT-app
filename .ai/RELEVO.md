# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-scan-speed

## 3 líneas
Scanner SPEED en worktree aislado: una pantalla (DENTRO/FUERA + input + último resultado), prefetch zonas, caché evento/zona en localStorage, haptic + reduced motion PDA, microcopy ultra corta. Base: scanner-terror-ux + entry/exit + zones list API.

## Hecho
- Rama/worktree `cursor/access-scan-speed` desde `cursor/scanner-terror-ux`.
- UI puerta: solo dirección + escaneo + feedback; métricas/ops fuera del flujo primario.
- Prefetch `GET /access/events/:eventId/zones` + query `useEventAccessZones`; `boletera_scan_event` / `boletera_scan_zone`.
- Microcopy: DENTRO / FUERA / YA DENTRO — SALIDA / YA FUERA / DENEGADO / EN COLA.
- `navigator.vibrate` en OK/deny; clase `.pda` + `prefers-reduced-motion`.

## A medias
- Merge a main cuando Adam diga (junto con demás access-* / scanner-*).
- Access policy: ops internos only; promotor reports-only.
- Adam: MP tokens + webhook + smoke; DNS apex/admin/demo/panel solo con pedido explícito.

## Siguiente
1. Smoke PDA: scan ENTRY→DENTRO, re-scan→YA DENTRO — SALIDA, EXIT→FUERA.
2. Merge access-* restantes con RBAC internal-only.
3. Adam: MP + DNS solo si lo pide.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
