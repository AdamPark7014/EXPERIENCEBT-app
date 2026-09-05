# FICTI Accesos — React en panel DO (no Nest)

**Actualizado 2026-09-05:** Accesos FICTI es **React + TypeScript** en
`https://panel.experiencebt.com.mx/accesos` (repo EVENTO-ELISA `panel/ui`).

| Pieza | Host | Stack |
|-------|------|--------|
| Panel ops + Accesos SPA | `panel.experiencebt.com.mx` | Flask (registros) + React Accesos |
| Registro + escáner PDA | `demo.experiencebt.com.mx` | React registro + `/escanear` |
| Boletera / terror | `manager.terror…` | Nest Hetzner — **aparte, se deja** |

Módulos: pulso, escáner ENTRY/EXIT/**reingreso**, zonas/aforo (demo PDA y panel
comparten `accesos_zonas`), cámara + cola offline, búsqueda + gafete **5×8**,
informes (zona/reingresos/CSV/XLSX). Rol `interno` opera puerta/impresión;
`promotor` informes (y búsqueda sin imprimir).

No hay iframe Nest, no hay proxy `/embed|/scanner` a Hetzner, no hay Jinja Accesos.
