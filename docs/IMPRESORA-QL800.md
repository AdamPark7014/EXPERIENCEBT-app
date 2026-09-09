# Impresora Brother QL-800 — cualquier laptop

El camino correcto es **browser → agente local en la misma PC → spooler Windows → USB**.
Hetzner no imprime etiquetas: la QL-800 es USB en la laptop del operador.

**FICTI Accesos** (`panel.experiencebt.com.mx/accesos/buscar`):

- Preferido: botón **Imprimir en QL (agente local)** → PNG a
  `POST http://127.0.0.1:9631/print-label` con media `62mm Cinta continua`.
- Alternativa: **Imprimir boleto** (ventana aislada `@page 62mm 100mm`) o
  **Abrir PDF**. Chrome **no** fija el form Brother; si el job sale
  `29mm × 90mm`, el driver usó el papel por defecto de Windows.

## Instalar en 3 pasos (sin Node, sin admin)

Solo hace falta **Windows PowerShell 5.1**, que viene con Windows 10/11.

1. **Driver Brother QL-800** instalado y la impresora por USB encendida (aparece en
   Configuración → Impresoras). Descarga oficial:
   <https://support.brother.com/g/b/downloadtop.aspx?c=us&lang=en&prod=lpql800eus>
2. Descarga el ZIP y **Extraer todo**:
   - Accesos offline panel: `https://panel.experiencebt.com.mx/static/print-bridge.zip`
   - O genera local: `powershell -File tools\print-bridge\pack.ps1` → `dist/print-bridge-windows.zip`
3. Doble clic en **`Instalar-Impresora-QL.cmd`** dentro de la carpeta extraída.

El instalador termina con **«Listo. En Accesos usa Imprimir en QL.»**, abre `/health` en el
navegador e imprime una etiqueta de prueba. El agente queda instalado en
`%LOCALAPPDATA%\ExperienceBT\print-bridge\app` y arranca solo al iniciar sesión (acceso
directo en `shell:startup`), sin ventana. Funciona desde una carpeta descomprimida por
Explorer (quita la marca de Internet) y desde OneDrive/Escritorio con espacios en la ruta.

Si SmartScreen muestra «Windows protegió su PC»: **Más información → Ejecutar de todas formas**.

### Qué hace el instalador

1. `Unblock-File` de los archivos.
2. Copia a `%LOCALAPPDATA%\ExperienceBT\print-bridge\app\`.
3. Acceso directo **ExperienceBT Impresora QL** en Inicio → `wscript.exe run-hidden.vbs` → `agent.ps1` oculto.
4. Si no hay ninguna impresora `QL-800` en Windows: mensaje claro, abre la página del driver y termina.
5. Papel por defecto **62 mm cinta continua** (`CustomMediaSize259` / `ContinuousLengthTape`)
   editando solo `PageMediaSize` del PrintTicket; **no** toca `PageOutputColor` (tipo de rollo).
6. Detiene cualquier agente previo en el puerto (Node o PowerShell).
7. Arranca el agente oculto, espera `/health` hasta 15 s, abre `/health` y lanza `POST /test`.

### Desinstalar

Doble clic en **`Desinstalar-Impresora-QL.cmd`**: para el agente, quita el acceso directo de
Inicio y borra la carpeta `app`. Conserva `state.json` y `agent.log`. No toca el driver.

### Depuración

- `start.cmd` arranca el agente **visible** en una ventana (mismo `agent.ps1`).
- Log: `%LOCALAPPDATA%\ExperienceBT\print-bridge\agent.log` (rota a `.1` al pasar de 1 MB).
- `start-node.cmd` arranca la alternativa Node (`server.mjs`, requiere Node 20+). Mismo contrato.

## Rollo: auto-detección mono / negro-rojo

La Brother exige que el «Tipo de papel» del driver (`psk:PageOutputColor`) coincida con el
rollo físico: **DK-2251 negro/rojo** → `psk:Color`; **monocromo** (DK-22205, DK-2205…) →
`psk:Monochrome`. Si no coincide, pausa el trabajo con «cambie el tipo de papel» y no sale nada.

`print-label.ps1` lo gestiona en cada impresión: prueba el último modo que funcionó
(`state.json`) → el default de Windows → el otro. Vigila la cola tras spoolear; si el job
entra en Error/Pausado lo cancela y reintenta con el otro modo. Guarda el modo bueno en
`%LOCALAPPDATA%\ExperienceBT\print-bridge\state.json` y lo replica al default del driver
(Chrome y P-touch coinciden desde entonces). `GET /health` lo expone como `colorMode`.
Forzar: `colorMode: "mono" | "redblack"` en el POST (`auto` por defecto).

## Media: cinta continua 62 mm (default actual)

| Qué | Valor |
|-----|--------|
| Rollo físico | **62mm Cinta continua** (DK continuous: DK-2205 mono, DK-2251 negro/rojo, …) |
| Tamaño de página / corte | **62 mm × ~100 mm** (un gafete: nombre + QR + folio) |
| Nombre en Windows (ES) | `62mm Cinta continua` (GDI: `62mm`) |
| Nombre en Windows (EN) | `62mm Continuous` |

**No uses** `62mm × 29mm` (die-cut DK-11209) ni `29mm × 90mm` (die-cut angosto)
si el rollo cargado es cinta continua 62 mm: Brother rechaza el job con
«el rollo… no coincide con el seleccionado en la aplicación».

Si cambias de rollo, edita `LABEL_*` en `.env` (instalado:
`%LOCALAPPDATA%\ExperienceBT\print-bridge\app\.env`) y reinicia el agente.

## Requisitos por laptop

1. Driver Brother QL-800 instalado (aparece en Impresoras de Windows).
2. QL-800 conectada por USB y encendida (cola no offline).
3. Rollo **62mm Cinta continua** cargado (mono o negro/rojo; el agente detecta cuál).
4. Windows 10/11 con Windows PowerShell 5.1 (de serie). Sin Node, sin admin.
5. Chrome: al primer «Imprimir en QL», **Permitir** el acceso a la red local.

## Verificar

```powershell
Invoke-RestMethod http://127.0.0.1:9631/health
```

Esperado: `ok: true`, `agent: "powershell"`, `installed: true`, `printerName: "Brother QL-800"`,
`colorMode: "redblack" | "mono" | null` (null hasta la primera impresión), `printersAll` con
las impresoras de Windows.

```powershell
Invoke-RestMethod http://127.0.0.1:9631/printers
Invoke-RestMethod -Method POST http://127.0.0.1:9631/test -ContentType 'application/json' -Body '{}'
```

`/test` devuelve `ok: true`, `paper: "62mm"`, `colorMode`, `watched: "printed"`.

## Flujo en Taquilla / Admin (ExperienceBT Nest)

1. Agente instalado en **esa** laptop (`Instalar-Impresora-QL.cmd`).
2. Abrir **Taquilla → Ajustes** o **Admin → Control de accesos → Dispositivos**.
3. URL del agente: `http://127.0.0.1:9631` (por defecto; se guarda en localStorage).
4. **Probar agente** → carga el dropdown de impresoras Windows.
5. Elegir la QL-800 (o dejar auto-detect) → **Imprimir prueba**.

## Flujo FICTI Accesos (panel.experiencebt.com.mx)

### A) Agente local (recomendado — evita 29×90)

1. En esa PC: USB QL-800 + driver + `Instalar-Impresora-QL.cmd` (health OK en :9631).
2. Buscar persona → **Ver e imprimir**.
3. Si el modal dice **QL lista · Brother QL-800 · rollo negro/rojo** → **Imprimir boleto** (botón único).
4. Chrome pregunta por la **red local** la primera vez → **Permitir**.
5. Job en cola Windows: **ExperienceBT-QL-62x100**, papel **62mm** (no 29×90). El boleto es
   **apaisado** (94 × 59 mm: QR a un lado, tipo y nombre al otro); el agente lo gira 90° y lo
   centra en el área imprimible (58.9 × 94.2 mm).
6. Al salir, el panel registra la impresión (`accesos_impresiones`) y muestra «Impreso ×N»;
   «Marcar como no impreso» lo deshace.

Si el agente está offline, el modal muestra **Instalar impresora en esta PC** (ZIP + 3 pasos)
y «Ya la instalé, comprobar». Si la QL-800 está apagada o sin USB, el chip dice «Impresora
apagada o desconectada» (`printerOnline: false`) y el agente no encola nada.
**No** hay fallback silencioso a `window.print`.

### B) Chrome print (secundario, con aviso)

1. Solo si el agente no está disponible y aceptas el riesgo.
2. Botón **Imprimir con Chrome (no recomendado)** — aviso grande en UI.
3. Destino: **Brother QL-800** · papel **62mm Cinta continua** · márgenes ninguno · pies OFF.
4. El instalador ya deja el papel default del driver en 62 mm continua; si no, `set-ql-media.ps1`.

## Auto-detect de impresora

Orden al resolver el nombre del spooler:

1. Nombre elegido en la UI (`printerName` en el POST / override en `?printer=`), si está instalado.
2. `PRINTER_NAME` en `.env`, si no vacío **y** aparece en `Get-Printer`.
3. Primera impresora que coincida con `/Brother\s*QL-?800/i`.
4. Si no, primera que coincida con `/QL-?800/i`.

Si `PRINTER_NAME` apunta a un nombre que no existe en esa PC, se ignora y se usa auto-detect.
No hace falta hardcodear hostname ni un solo nombre de PC.

## API del agente

| Método | Ruta | Uso |
|--------|------|-----|
| `OPTIONS` | `*` | Preflight CORS: 204 + `Access-Control-Allow-Private-Network: true` |
| `GET` | `/health` | Estado + impresora resuelta + `printerOnline` / `printerOnlineReason` + `colorMode` + `agent` / `version` / `installed` |
| `GET` | `/printers` | Todas las impresoras Windows + `selected` |
| `POST` | `/test` | Etiqueta de prueba (JSON opcional `printerName`) |
| `POST` | `/print-label` | Etiqueta GDI (texto **o** `pngBase64` full-bleed); `colorMode` opcional |
| `POST` | `/print` | ESC/POS crudo: solo `server.mjs` (Node) con `PRINTER_HOST`; el agente PowerShell responde 400 |

Cuerpo de `/print-label`: `title`, `body`, `footer`, `pngBase64` | `imageBase64` | `png`
(con o sin prefijo `data:`), `widthMm`, `heightMm`, `mediaName`, `printerName` | `printer`,
`colorMode` (`auto` / `mono` / `redblack`).

Respuesta: `ok`, `via`, `printer`, `printerSource`, `documentName`, `paper`, `matchHow`,
`mode`, `colorMode`, `colorModeSource`, `watched`, `jobStatus`, `jobId`, `attempts`,
`windowsSynced`, `jobName`, `mediaName`, `widthMm`, `heightMm`. Error → `{ok:false, error}`
con 4xx/5xx.

Orígenes CORS: `https://panel.experiencebt.com.mx`, `https://demo.experiencebt.com.mx`,
`http://localhost:*`, `http://127.0.0.1:*`.

## Variables de entorno (`.env`, opcional)

| Variable | Default | Notas |
|----------|---------|--------|
| `PORT` / `BIND` | `9631` / `127.0.0.1` | Solo localhost |
| `PRINTER_NAME` | vacío | Opcional; vacío = auto-detect |
| `LABEL_WIDTH_MM` | `62` | Ancho cinta continua |
| `LABEL_HEIGHT_MM` | `100` | Largo de corte (~un gafete) |
| `LABEL_MEDIA_NAME` | `62mm Cinta continua` | Match spooler ES; EN: `62mm Continuous` |
| `PRINT_BRIDGE_TOKEN` | vacío | Opcional; si se define, exige `Authorization` |
| `PRINTER_HOST` | vacío | Solo `server.mjs` (térmica Epson :9100) |

Sin `.env` el agente usa los defaults. El instalador copia el `.env` que haya junto a los
archivos (el ZIP no lo incluye) y no sobrescribe uno ya instalado si el origen no trae.

## Arquitectura

```
Accesos / Admin / Taquilla (browser en la laptop)
        │  GET/POST http://127.0.0.1:9631  (CORS + Private Network Access)
        ▼
agent.ps1  (HttpListener, PowerShell 5.1, oculto, arranca con Windows)
        │  powershell.exe -File print-label.ps1  (papel 62mm + tipo de rollo + vigila cola)
        ▼
Spooler Windows → Brother QL-800 → USB
```

## Qué ya existe en el repo

| Pieza | Rol |
|--------|-----|
| `tools/print-bridge` | Agente local: `agent.ps1` + instalador; `server.mjs` (Node) como alternativa |
| `apps/taquilla/lib/thermal.ts` | Cliente puente + dropdown |
| `apps/admin/lib/print-agent.ts` | Cliente admin |
| `apps/taquilla` Ajustes · `apps/admin` Dispositivos | UI «Imprimir prueba» |
| Térmica Epson 80 mm | Camino aparte (ESC/POS / Web Serial / face) |
| FICTI Accesos print | `EVENTO-ELISA-app` panel UI CSS `@page 62mm 100mm` |

## Problemas típicos

| Síntoma | Qué hacer |
|---------|-----------|
| Chrome pide permiso de **red local** / dispositivos locales | **Permitir**. Si se negó: candado → Permisos del sitio → Red local → Permitir, y recargar. |
| Brother parpadea: «cambie el tipo de papel» / «el rollo no coincide» | El agente reintenta con el otro modo. Si persiste: rollo **62 mm cinta continua** (no 29×90 ni 62×29). |
| Tapa abierta / luz roja | Cerrar la tapa hasta el clic, rollo bien asentado, reintentar. |
| Cola atascada (Error / Pausado) | Impresoras → Brother QL-800 → Abrir cola → cancelar todo; apagar y encender; reintentar. |
| «Puente inaccesible» | `Invoke-RestMethod http://127.0.0.1:9631/health`; si no responde, `start.cmd` (visible) o repetir el instalador; ver `agent.log`. |
| Sin `QL-800` en `printersAll` | Driver no instalado / USB desconectado / Offline en Windows. |
| «Impresora apagada o desconectada» (`printerOnline: false`) | Encender la QL-800 y revisar el USB; Windows la marca «sin conexión» y el agente falla en segundos sin encolar. |
| Boleto girado, corrido o cortado | El agente gira los PNG apaisados y centra en `PrintableArea`; si sale cortado, el papel del driver no es `62mm` continuo: repetir el instalador. |
| No arranca al iniciar sesión | Debe existir `ExperienceBT Impresora QL.lnk` en `shell:startup`; repetir el instalador. |
| Chrome con encabezados/pies on (ruta B) | Espacio muerto + páginas de más: desactivar pies. |
| Confundir QL con térmica 80 mm | Usar `/test`, no `/print` ESC/POS. |
