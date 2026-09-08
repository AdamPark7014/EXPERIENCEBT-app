# Impresora Brother QL-800 — cualquier laptop

El camino correcto es **browser → agente local en la misma PC → spooler Windows → USB**.
Hetzner no imprime etiquetas: la QL-800 es USB en la laptop del operador.

## Requisitos por laptop

1. Driver Brother QL-800 instalado (aparece en Impresoras de Windows).
2. QL-800 conectada por USB y encendida (cola no Offline).
3. Node.js 20+ en PATH.
4. Repo clonado (o al menos la carpeta `tools/print-bridge`).

## Arranque en un clic (recomendado)

```text
tools\print-bridge\start.cmd
```

Eso: comprueba Node, crea `.env` desde `.env.example` si falta, arranca el agente en
`http://127.0.0.1:9631` y abre `/health` en el navegador.

Alternativas:

```powershell
pnpm print-bridge
# o
cd tools\print-bridge
pwsh -File .\start.ps1 -OpenBrowser
```

## Flujo en Taquilla / Admin

1. Arrancar el agente en **esa** laptop (`start.cmd`).
2. Abrir **Taquilla → Ajustes** o **Admin → Control de accesos → Dispositivos**.
3. URL del agente: `http://127.0.0.1:9631` (por defecto; se guarda en localStorage).
4. **Probar agente** → carga el dropdown de impresoras Windows.
5. Elegir la QL-800 (o dejar auto-detect) → **Imprimir prueba**.

## Auto-detect de impresora

Orden al resolver el nombre del spooler:

1. Nombre elegido en la UI (`printerName` en el POST / override en `?printer=`), si está instalado.
2. `PRINTER_NAME` en `tools/print-bridge/.env`, si no vacío **y** aparece en `Get-Printer`.
3. Primera impresora que coincida con `/Brother\s*QL-?800/i`.
4. Si no, primera que coincida con `/QL-?800/i`.

Si `PRINTER_NAME` apunta a un nombre que no existe en esa PC, se ignora y se usa auto-detect.
No hace falta hardcodear hostname ni un solo nombre de PC.

## API del agente

| Método | Ruta | Uso |
|--------|------|-----|
| `GET` | `/health` | Estado + impresora resuelta + listas |
| `GET` | `/printers` | Todas las impresoras Windows + `selected` |
| `POST` | `/test` | Etiqueta de prueba (JSON opcional `printerName`) |
| `POST` | `/print-label` | Etiqueta GDI |
| `POST` | `/print` | ESC/POS crudo solo si `PRINTER_HOST` (Epson red) |

Smoke:

```powershell
Invoke-RestMethod http://127.0.0.1:9631/health
Invoke-RestMethod http://127.0.0.1:9631/printers
Invoke-RestMethod -Method POST http://127.0.0.1:9631/test -ContentType 'application/json' -Body '{}'
```

## Variables de entorno (`.env` local)

| Variable | Default | Notas |
|----------|---------|--------|
| `PORT` / `BIND` | `9631` / `127.0.0.1` | Solo localhost |
| `PRINTER_NAME` | vacío | Opcional; vacío = auto-detect |
| `LABEL_*` | 62×29 mm | Ajusta al rollo DK real |
| `PRINT_BRIDGE_TOKEN` | vacío | Opcional; si se define, exige `Authorization` (útil si más adelante usas LAN) |
| `PRINTER_HOST` | vacío | Solo térmica Epson :9100 |

## Arquitectura

```
Admin / Taquilla (browser en la laptop)
        │  GET/POST http://127.0.0.1:9631
        ▼
tools/print-bridge (BIND=127.0.0.1)
        │  auto-detect / UI printerName
        ▼
Spooler Windows → Brother QL-800 → USB
```

## Qué ya existe en el repo

| Pieza | Rol |
|--------|-----|
| `tools/print-bridge` | Agente local + `start.cmd` / `start.ps1` |
| `apps/taquilla/lib/thermal.ts` | Cliente puente + dropdown |
| `apps/admin/lib/print-agent.ts` | Cliente admin |
| `apps/taquilla` Ajustes · `apps/admin` Dispositivos | UI «Imprimir prueba» |
| Térmica Epson 80 mm | Camino aparte (ESC/POS / Web Serial / face 5×8) |

## Bloqueadores típicos

- Driver no instalado / USB desconectado / Offline en Windows.
- Agente no corriendo → «Puente inaccesible» → `start.cmd`.
- Rollo DK distinto a `LABEL_*` → corte raro.
- Confundir QL con térmica 80 mm: usar `/test`, no `/print` ESC/POS.
