# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/scanner-terror-ux

## 3 líneas
Scanner mobile/PDA-first: `/scanner/mobile` sin chrome, toggle ENTRADA/SALIDA ≥48px, wedge siempre enfocado, feedback masivo + optimistic <100ms, recientes swipeables, contraste B/N/plata. PROMOTER bloqueado en UI (API ya lo niega).

## Hecho
- `/scanner/mobile` kiosk (shell sin sidebar/topbar) + safe areas / landscape PDA.
- Toggle grande + flip 1 toque; input wedge full-width autofocus; feedback masivo outdoor.
- Optimistic `pending` al submit; `RecentValidations` swipeable; contraste alto.
- `ScannerAccessGate` / `canOperateScanner` — PROMOTER/ARTIST/CUSTOMER blocked.
- Base previa: ENTRY/EXIT deny loud, latency chip, B/N/plata terror.

## A medias
- Por mergear a main: esta rama (+ access-* siblings, ia-panels, etc.).
- Adam: MP tokens + webhook + smoke API recreate.

## Siguiente
1. Smoke phone+PDA (notas abajo en commit / chat).
2. Merge `cursor/scanner-terror-ux` tras review.
3. Merges access restantes / Adam MP.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global

## Smoke notes (phone + PDA)
1. Abrir `/scanner/mobile` en teléfono (portrait) y PDA landscape — sin sidebar; safe area OK.
2. Campo wedge enfocado; escanear con lector USB/BT → feedback «Validando…» inmediato; OK/deny legible a sol.
3. 1 toque ENTRADA↔SALIDA; deslizar lista recientes.
4. Contraste alto + sol: B/N/plata legible.
5. Login PROMOTER → bloqueo UI + link a reportes; ops SCANNER/ADMIN OK.
