# RELEVO

- **Último turno:** claude-code
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver git log) — print-bridge: rollo negro/rojo auto, PNG centrado, agente PowerShell sin Node + instalador

## 3 líneas
La QL-800 rechazaba todo job (aun con papel 62 mm) porque el rollo es **DK-2251 negro/rojo**
y el driver mandaba monocromo; solo respeta `psk:PageOutputColor` por PrintTicket XML.
`print-label.ps1` lo fija, vigila la cola, cancela y reintenta; `agent.ps1` sustituye a Node.

## Qué dejó el turno anterior y sigue en pie

- Shell GLOBAL↔EVENT / landings / módulos del workspace (c9f9e2b) en Hetzner.
- Migración RBAC prod **no aplicada**.
- Filtrado órdenes por `eventId`; Agent 6 ES→EN middleware.

## Hecho en este turno

- `tools/print-bridge/print-label.ps1`: `-ColorMode auto|mono|redblack`; fija `PageOutputColor`
  (`psk:Color`/`psk:Monochrome`) con `Set-PrintConfiguration -PrintTicketXml` (GDI `Color` y
  `-Color` NO funcionan: driver mono para GDI); vigila la cola (Paused+Error = rechazo), cancela,
  reintenta con el otro modo, guarda el modo bueno en `%LOCALAPPDATA%\ExperienceBT\print-bridge\state.json`.
  PNG ajustado y centrado en `PrintableArea` (58.9×94.2 mm; antes salía corrido/recortado).
- `server.mjs` 0.2.0: `Access-Control-Allow-Private-Network`, `colorMode` en request/response/health.
- `agent.ps1` (PS 5.1, HttpListener, mismo contrato), `run-hidden.vbs`, `install.ps1` +
  `Instalar-Impresora-QL.cmd` (copia a LOCALAPPDATA, .lnk en Inicio, papel 62 mm, arranque oculto,
  etiqueta de prueba), `uninstall.ps1` + `Desinstalar-Impresora-QL.cmd`, `start.cmd` sin Node,
  `start-node.cmd`, `pack.ps1 -CopyTo`. README y `docs/IMPRESORA-QL800.md` reescritos.
- Instalado y corriendo en la laptop de Adam (`/health` → `agent: powershell 0.3.0 installed`).
- 09-09: `print-label.ps1` gira 90° los PNG apaisados (boleto horizontal 94×59) y falla rápido si la
  QL está apagada/sin USB (`WorkOffline`), con mensaje limpio en stderr (`trap`). `agent.ps1` y
  `server.mjs` exponen `printerOnline` / `printerOnlineReason` en `/health`. Copias en LOCALAPPDATA actualizadas.
- ZIP nuevo copiado a EVENTO-ELISA-app `panel/static/print-bridge.zip` (commit allí).
- `apps/admin/lib/print-agent.ts`, `apps/taquilla/lib/thermal.ts`: fetch loopback + campos nuevos (tsc OK).

## A medias / siguiente

- Deploy del panel Accesos (repo EVENTO-ELISA-app) — lo hace Adam con `DO_ROOT_PASSWORD`.
- `agent.ps1` no hace ESC/POS por red (`/print`); sigue solo en `server.mjs`.
- Migración RBAC prod; filtrado por `eventId`; Agent 6.

## No tocar

- Android / iOS. Corporativo / `apps/api` auth.
- No `git reset --hard` / `git checkout --` / `git clean` / `git stash drop`.
- No migraciones prod. No escribir password DO en repo.
