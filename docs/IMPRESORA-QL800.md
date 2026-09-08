# Impresora QL-800 (etiquetas) — laptop local

## Hallazgo importante

En la laptop de Adam Windows reporta **`Brother QL-800`** (driver Brother QL-800, puerto USB002). No aparece ninguna Epson LabelWorks QL. Brother fabrica la serie QL-800; Epson LabelWorks es otra familia. Experience usa el nombre del spooler Windows (`PRINTER_NAME`), configurable por entorno.

## Qué ya existía en el repo

| Pieza | Rol |
|--------|-----|
| `apps/taquilla/lib/thermal.ts` | ESC/POS: Web Serial → puente localhost → popup |
| `apps/taquilla/lib/ticket-print.ts` | Boleto térmico 80 mm Epson |
| `apps/taquilla/lib/ticket-face-print.ts` | Face 5×8 in vía `window.print` (Chrome) |
| `apps/registro-web` gafetes | PDF + diálogo de impresión del sistema |
| `tools/print-bridge` | **Nuevo** — agente local (antes solo referenciado en comentarios) |

No hay `DeviceManager` de impresión ni endpoint Nest de impresión en Hetzner (correcto: la impresora USB vive en la laptop).

## Arquitectura (sin romper prod)

```
Admin / Taquilla (browser)
        │  POST http://127.0.0.1:9631/test
        ▼
tools/print-bridge (solo BIND=127.0.0.1)
        │  GDI Windows / PrintDocument
        ▼
Spooler: PRINTER_NAME=Brother QL-800  →  USB
```

Variables locales (nunca hardcodear la laptop en el API de Hetzner):

| Variable | Dónde | Ejemplo |
|----------|--------|---------|
| `PRINTER_NAME` | `tools/print-bridge/.env` | `Brother QL-800` |
| `LABEL_WIDTH_MM` / `LABEL_HEIGHT_MM` | idem | `62` / `29` |
| `LABEL_MEDIA_NAME` | idem | `62mm x 29mm` |
| `PRINT_AGENT_URL` / `NEXT_PUBLIC_PRINT_AGENT_URL` | opcional en UI | `http://127.0.0.1:9631` |
| `PRINTER_HOST` | opcional | IP Epson térmica Ethernet :9100 |

## Pasos para imprimir una etiqueta de prueba hoy

1. Confirmar impresora en Windows:
   ```powershell
   Get-Printer | Where-Object Name -match 'QL|Brother|Epson|Label'
   ```
   Debe listar `Brother QL-800` (o el nombre que copies a `.env`).

2. Cargar el tamaño de cinta correcto en el driver Brother (recomendado de prueba: **62mm x 29mm**). Si usas otro DK, edita `LABEL_*` en `.env`.

3. Arrancar el agente (terminal en el repo):
   ```powershell
   cd tools\print-bridge
   copy .env.example .env   # solo la primera vez; ajusta PRINTER_NAME
   node server.mjs
   ```
   Debe decir: `[print-bridge] http://127.0.0.1:9631`.

4. Smoke sin UI:
   ```powershell
   Invoke-RestMethod http://127.0.0.1:9631/health
   Invoke-RestMethod -Method POST http://127.0.0.1:9631/test -ContentType 'application/json' -Body '{}'
   ```

5. Desde Experience:
   - **Taquilla** → Ajustes → sección «Etiqueta QL» → **Imprimir prueba**
   - **Admin** → Control de accesos → Dispositivos → **Imprimir prueba**

URL del agente por defecto: `http://127.0.0.1:9631` (localStorage / `NEXT_PUBLIC_PRINT_AGENT_URL`).

## Bloqueadores típicos

- Impresora apagada / cable USB desconectado / Offline en cola de Windows.
- `PRINTER_NAME` distinto al de `Get-Printer` (espacios, idioma).
- Tamaño de etiqueta en `.env` distinto al rollo físico → corte raro o vacío.
- Agente no corriendo → UI: «Puente inaccesible».
- Confundir con térmica Epson 80 mm: ESC/POS (`/print`) no alimenta el QL; usar `/test` o `/print-label`.

## Relación con térmica Epson 80 mm

Sigue el flujo de taquilla (serial / `PRINTER_HOST` :9100 / face 5×8). El QL-800 es camino aparte de etiquetas GDI.
