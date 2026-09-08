# Impresora Brother QL-800 — cualquier laptop

El camino correcto es **browser → agente local en la misma PC → spooler Windows → USB**.
Hetzner no imprime etiquetas: la QL-800 es USB en la laptop del operador.

**FICTI Accesos** (`panel.experiencebt.com.mx/accesos/buscar`):

- Preferido: botón **Imprimir en QL (agente local)** → PNG a
  `POST http://127.0.0.1:9631/print-label` con media `62mm Cinta continua`.
- Alternativa: **Imprimir boleto** (ventana aislada `@page 62mm 100mm`) o
  **Abrir PDF**. Chrome **no** fija el form Brother; si el job sale
  `29mm × 90mm`, el driver usó el papel por defecto de Windows.

## Media: cinta continua 62 mm (default actual)

| Qué | Valor |
|-----|--------|
| Rollo físico | **62mm Cinta continua** (DK continuous, p. ej. DK-2205 / DK-2211) |
| Tamaño de página / corte | **62 mm × ~100 mm** (un gafete: nombre + QR + folio) |
| Nombre en Windows (ES) | `62mm Cinta continua` |
| Nombre en Windows (EN) | `62mm Continuous` |

**No uses** `62mm × 29mm` (die-cut DK-11209) ni `29mm × 90mm` (die-cut angosto)
si el rollo cargado es cinta continua 62 mm: Brother rechaza el job con
«el rollo… no coincide con el seleccionado en la aplicación».

Si cambias de rollo, edita `LABEL_*` en `tools/print-bridge/.env` y reinicia el agente.

## Requisitos por laptop

1. Driver Brother QL-800 instalado (aparece en Impresoras de Windows).
2. QL-800 conectada por USB y encendida (cola no offline).
3. Rollo **62mm Cinta continua** cargado (o el que hayas puesto en `LABEL_*`).
4. Node.js 20+ en PATH.
5. Repo clonado (o al menos la carpeta `tools/print-bridge`).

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

## Flujo en Taquilla / Admin (ExperienceBT Nest)

1. Arrancar el agente en **esa** laptop (`start.cmd`).
2. Abrir **Taquilla → Ajustes** o **Admin → Control de accesos → Dispositivos**.
3. URL del agente: `http://127.0.0.1:9631` (por defecto; se guarda en localStorage).
4. **Probar agente** → carga el dropdown de impresoras Windows.
5. Elegir la QL-800 (o dejar auto-detect) → **Imprimir prueba**.

## Flujo FICTI Accesos (panel.experiencebt.com.mx)

### A) Agente local (recomendado — evita 29×90)

1. `tools\print-bridge\start.cmd` en **esa** laptop (health OK en :9631).
2. Buscar persona → **Ver e imprimir**.
3. **Imprimir en QL (agente local)** — manda PNG 62×100 con
   `LABEL_MEDIA_NAME=62mm Cinta continua`. En el estado Brother el job debe
   decir **62mm**, no 29×90.

### B) Chrome print / PDF

1. Buscar persona → **Imprimir boleto** (ventana `Gafete 62x100 mm`) o **Abrir PDF**.
2. Destino: **Brother QL-800**.
3. **Más ajustes**:
   - Papel / tamaño: **62mm Cinta continua** (no Letter, no 29×90, no 62×29 die-cut).
   - Márgenes: **Ninguno**.
   - **Encabezados y pies de página: desactivados**.
4. Vista previa: **1 hoja**.
5. **Una vez por PC:** Impresoras y escáneres → Brother QL-800 →
   Preferencias de impresión → papel por defecto **62mm Cinta continua**.

Si el diálogo / Brother Status sigue en **29×90**, Chrome ignoró `@page` y
tomó el default del driver → usa el camino A o cambia preferencias (paso 5).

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
| `POST` | `/print-label` | Etiqueta GDI (texto **o** `pngBase64` full-bleed) |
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
| `LABEL_WIDTH_MM` | `62` | Ancho cinta continua |
| `LABEL_HEIGHT_MM` | `100` | Largo de corte (~un gafete) |
| `LABEL_MEDIA_NAME` | `62mm Cinta continua` | Match spooler ES; EN: `62mm Continuous` |
| `PRINT_BRIDGE_TOKEN` | vacío | Opcional; si se define, exige `Authorization` |
| `PRINTER_HOST` | vacío | Solo térmica Epson :9100 |

Si ya tenías `.env` con `62×29`, actualízalo a mano (start.cmd no sobrescribe `.env` existente).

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
| Térmica Epson 80 mm | Camino aparte (ESC/POS / Web Serial / face) |
| FICTI Accesos print | `EVENTO-ELISA-app` panel UI CSS `@page 62mm 100mm` |

## Bloqueadores típicos

- Driver no instalado / USB desconectado / Offline en Windows.
- Agente no corriendo → «Puente inaccesible» → `start.cmd`.
- **Rollo DK ≠ tamaño del job** → error Brother «no coincide». Instala/elige
  **62mm Cinta continua** en el diálogo y en `LABEL_*`.
- Chrome con encabezados/pies on → espacio muerto + páginas de más.
- Confundir QL con térmica 80 mm: usar `/test`, no `/print` ESC/POS.
