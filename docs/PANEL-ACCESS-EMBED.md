# FICTI Accesos — frontera (no Nest)

**Actualizado 2026-09-04:** Accesos FICTI **no** se embebe desde Nest/Hetzner.

| Pieza | Host | Stack |
|-------|------|--------|
| Panel ops FICTI | `panel.experiencebt.com.mx` | Flask DO (ELISA `panel/`) |
| Registro + escáner gafetes | `demo.experiencebt.com.mx` | Flask DO (`/escanear`) |
| Boletera / terror | `manager.terror…` etc. | Nest Hetzner — **aparte** |

El nav **Accesos** del panel apunta al escáner nativo de `demo` y muestra asistencias del resumen Flask. No hay iframe Nest, no hay proxy `/embed|/scanner` a Hetzner, no hay tenant Nest `demo` para FICTI.

Histórico (revertido): nginx DO → `manager.terror` + iframe `/embed/access`. No reintroducir.
