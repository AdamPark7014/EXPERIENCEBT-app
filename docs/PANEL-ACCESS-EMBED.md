# FICTI Accesos — React + TypeScript en panel DO (no Nest, no Flask Accesos)

**Actualizado 2026-09-05:** Accesos FICTI es **React + TypeScript** en
`https://panel.experiencebt.com.mx/accesos` (repo EVENTO-ELISA `panel/ui` +
`panel/accesos-api`). Las APIs `/api/accesos/*` y el PDA `/api/escanear` ya
**no** pasan por Flask.

| Pieza | Host | Stack |
|-------|------|--------|
| Panel ops + Accesos SPA | `panel.experiencebt.com.mx` | Flask (registros/login) + React Accesos |
| Accesos API | `/api/accesos/*` | **Hono/Node** (`eventos_accesos_api`) |
| Registro + escáner PDA | `demo.experiencebt.com.mx` | React registro + `/escanear` → API TS |
| Boletera / terror | `manager.terror…` | Nest Hetzner — **aparte, se deja** |

Módulos: pulso, escáner ENTRY/EXIT/**reingreso**, zonas/aforo (demo PDA y panel
comparten `accesos_zonas`), cámara + cola offline, búsqueda + gafete **5×8**,
informes (zona/reingresos/CSV/XLSX). Rol `interno` opera puerta/impresión;
`promotor` informes (y búsqueda sin imprimir).

No hay iframe Nest, no hay proxy `/embed|/scanner` a Hetzner, no hay Jinja Accesos.
Flask residual solo para login/registros/Excel — no Accesos.
