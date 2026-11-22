# LAST-BOOT FUSION — 2026-11-22 12:25:47

Surface: **cursor**
Repo: `C:\dev\apps\EXPERIENCEBT-app`
Rama: **main**
Perfil: **generic**
Tier: **CURSOR**
EXEC-PACKET: **FILLED**
Worktrees: **1**
Task: CONTINUAR noche 22-11: 1-3 huecos + tests EXPERIENCEBT

## Tools de este proyecto
- relevo
- project-index
- rg
- git
- ollama:qwen3.5:9b
- open-webui

Notas del perfil: Perfil por defecto

## Worktrees activos
```
C:/dev/apps/EXPERIENCEBT-app 940f39b [main]
```

## Worker local
```
Ollama vivo=True; digest: 120 archivos (hace 938h); llamadas7d=8319. NO_LLM -> LOCAL -> review del instructor actual. Detalles: LOCAL-DELEGATION.md.
```

## Rol
ROL: cursor implementa su tarea completa. Handoff solo cuando Adam lo pide.
Leer y aplicar C:\dev\scripts\ai-os\AGENT-POLICY.md completo antes de trabajar.
SOLO main; sin ramas, worktrees, PRs ni force-push. Un escritor por archivo.
Si rama distinta de main: no escribir en ese repo; diagnosticar conservando cambios.
Leer reglas del producto y RELEVO; preservar trabajo previo antes de editar.
EXEC-PACKET: FILLED; usar solo si es handoff vigente solicitado por Adam.
NO_LLM -> Ollama/flota real -> implementar -> tests -> RELEVO -> commit en main.
Cierre: relevo.ps1 cerrar -Agente cursor -Mensaje "..."
Perfil: generic | Tier: CURSOR | Worktrees: 1 | Tools: relevo, project-index, rg, git, ollama:qwen3.5:9b, open-webui
Preparacion Ollama lanzada (solo lectura, no implementacion). Leer resultado cuando termine: C:\dev\.ai\local-sessions\C101B3EAF50057A379D7.result.json. Verificar cobertura y errores.
Leer C:\dev\scripts\ai-os\LOCAL-DELEGATION.md. Encargos completos -> draft -> revisar diff -> pulir -> pruebas reales.

## Pipeline
```
Agente actual -> NO_LLM + Ollama -> implementar -> tests -> RELEVO -> commit en main
Handoff solo por pedido de Adam.
```

## Relevo (disco)
```
=== RELEVO Claude/Cursor - estado real del proyecto ===
Repo : C:\dev\apps\EXPERIENCEBT-app
Rama : main

--- Ultimos commits (que agente los hizo) ---
940f39b  2026-11-15  [claude-code] chore(deps): parches y menores con Node 26
c7683ce  2026-11-14  [?          ] chore: excluir .respaldos-prod del contexto de Docker
13ea4ab  2026-11-14  [?          ] docs: quitar 29 documentos obsoletos y unificar índice en docs/INDICE.md
9d3a703  2026-09-27  [cursor     ] chore: git solo main (sin ramas, worktrees ni PRs)
d8f2407  2026-09-27  [cursor     ] WIP: rescate de trabajo sin commitear (2026-09-27)
25a980a  2026-09-09  [claude-code] feat(movil): los cinco modulos de la app Android conectados a la API
1a5b96a  2026-09-09  [?          ] fix(print-bridge): la pausa del driver Brother ya no se toma por rechazo
61d8c23  2026-09-09  [claude-code] feat(print-bridge): boleto apaisado girado 90 grados y deteccion de impresora apagada
495218a  2026-09-08  [claude-code] feat(print-bridge): rollo negro/rojo automatico, PNG centrado y agente PowerShell sin Node
7b50569  2026-09-08  [rescatado-por-claude-code] WIP: rescate de trabajo sin commitear (2026-09-08 17:03)
762f615  2026-09-08  [cursor     ] print-bridge ZIP standalone + CORS + job ExperienceBT-QL-62x100 + set-ql-media 62mm
8cfd9f5  2026-09-08  [rescatado-por-cursor] WIP: rescate de trabajo sin commitear (2026-09-08 16:53)

--- Sin commitear ahora mismo ---
(limpio)

--- .ai/RELEVO.md ---
# RELEVO

- **2026-11-15 (claude-code) — Dependencias al día con Node 26.13.1 / pnpm 10.34.9 (solo parches y menores). NO desplegado.**
  - 125 especificadores: next 16.4.6 (web/admin/taquilla/corporate) y 14.2.35 (registro-web), Nest 11.2.10 (api) y
    10.4.22 (registro-api), Prisma 6.19.3, React 19.3.1, typescript 5.9.3 y el resto de menores. `better-sqlite3` no se subió.
  - `pnpm-workspace.yaml` → `overrides`: los tipos de passport (`@types/passport*`) piden `@types/express: "*"` y al
    reinstalar pnpm les dio el 5 (el de registro-api): `apps/api/src/modules/auth/jwt.strategy.ts` dejaba de compilar.
    Se fijan a `^4.17.25`, como estaban en el lock anterior.
  - pnpm pidió recrear `node_modules` (sin TTY: `pnpm install --config.confirmModulesPurge=false`). `bcrypt` 5.1.1 no
    pudo bajar su binario: Node no valida la cadena nueva de Let's Encrypt (`YR1` → `Root YR`) de
    `release-assets.githubusercontent.com` y node-gyp no tiene Visual Studio. Se instaló con
    `NODE_EXTRA_CA_CERTS=<cadena YR>` (detalle en la memoria compartida `node26-npm12-trampas-instalar-y-probar.md`).
  - Verificado con Node 26: `turbo run check-types lint test build` 33/39; `next start` de la web responde 200; bcrypt carga;
    suite de auth de la API (`jest -c src/modules/auth/jest.config.cjs`) 44/44.
  - Las 6 que fallan ya fallaban antes y no son de dependencias: API `check-types`/`build` (los mismos 47 errores de
    `admin.service`, `admin.controller`, `access.service` y `willcall.service`), API `lint` (no hay configuración de
    ESLint), API `test` (`jest` sin configuración no transforma TypeScript), `registro-api#build` (funciones duplicadas en
    `registrations.service.ts` y cliente Prisma sin `registration`) y `@registro/web#build` (mezcla de tipos de React 18 y
    19 en `app/layout.tsx`; el lock anterior ya tenía las dos copias).
  - `package-lock.json` en la raíz es un resto viejo (el gestor es pnpm); no se tocó.
  - Mayores pendientes y su costo: `C:\dev\.ai\dependencias-2026-11.md`.

- **2026-11-14 (claude-code) — Limpieza de documentación (Adam: «quita documentación y unifica»).** Borrados 29 documentos obsoletos sin referencias (auditorías, planes y prompts viejos; están en el historial de git). Índice único del repo: `docs/INDICE.md`; índice de todos los proyectos: `C:\dev\DOCS.md`; memoria compartida de Codex/Claude/Cursor/Grok: `C:\dev\.ai\memoria`.

- **Último turno:** claude-code
- **Fecha:** 2026-09-09
- **Rama:** main
- **HEAD:** (ver git log) — app móvil Android: los cinco módulos conectados, `assembleDebug` verde

## 3 líneas
La app nativa Android pasa de esqueleto a producto: plataforma, consola de evento,
control de acceso, taquilla con impresora Bluetooth y usuarios con permisos por evento.
**19,030 líneas** de Kotlin, `assembleDebug` **verde**, APK debug generado.

## Qué dejó el turno anterior y sigue en pie

- Puente de impresión QL-800 (`tools/print-bridge`) instalado en la laptop de Adam. **No tocado.**
- Workspace de evento en la web (`c9f9e2b`): `/events/[eventId]/*` con hub, ventas, accesos,
  canales, taquillas, usuarios, página pública y configuración. Las rutas en español son
  redirecciones permanentes a las inglesas. **No tocado.**
- Migración RBAC **no aplicada en producción**.

## Hecho en este turno

### Android — los cinco módulos (antes eran marcadores de 25 líneas)
| Paquete | Archivos | Qué hace |
|---|---|---|
| `ui/platform` | 13 | consola del operador: inicio, eventos, clientes, órdenes con reembolso, liquidaciones, reportes, auditoría, operadores |
| `ui/event` | 13 | workspace del evento: resumen, fechas, órdenes, canales, taquillas, reportes, zonas, dominios, ajustes, auditoría |
| `ui/access` | 9 | puerta: cámara + ML Kit, veredicto a pantalla completa, actividad, aforo, ajustes |
| `ui/pos` | 10 | taquilla: alta de terminal, apertura de turno, venta, will call, corte Z con PIN |
| `ui/team` | 6 | usuarios con alcance por evento, políticas de permisos y roles personalizados |
| `core/{scan,pos,print,team}` | 13 | repositorios, cola offline de escaneos, ESC/POS sobre Bluetooth SPP |

### El fallo que costaba 42 errores
`EventConsoleRepository.kt` traía `metrics/*` dentro de un KDoc. **Los comentarios de bloque de
Kotlin anidan**: ese `/*` abría un comentario que se comía el resto del archivo, dejaba
`EventConsoleRepository` y `TimeSeriesResult` sin resolver y cascadeaba 38 errores más.
Una línea de comentario. Si vuelve a pasar, busca desbalance de `/*` vs `*/` antes de tocar código.

### `PosNavHost.kt` lo escribí yo
El agente de taquilla murió por límite de sesión con sus 4,633 líneas escritas pero sin cablear.
No usa `NavHost` a propósito: las cuatro pestañas comparten un solo `PosShiftViewModel` porque el
turno abierto tiene que ser el mismo objeto en venta, boletos y corte.

### Otros
- `AndroidManifest.xml`: añadido `VIBRATE` (la puerta se opera mirando a la gente, no a la pantalla).
- `apps/admin`: declaradas las cinco variables `--shell-sidebar-*` que se usaban 35 veces sin existir
  (los títulos de grupo salían como cajas grises) y reset del `<button>` del toggle.
- Restos de Pumpkin fuera del banner de instalación.

## Verificado

- `./gradlew assembleDebug` → **BUILD SUCCESSFUL**, `app-debug.apk`.
- `jest -c src/modules/auth/jest.config.cjs` → **44 pruebas, 4 suites, todas verdes**.
- `tsc --noEmit` en `apps/api` → **0 errores en `modules/auth` y `modules/mobile`**.
- Cero marcadores (`TODO`, «próximamente») y cero colores literales fuera de `ui/theme/`.

## A medias / siguiente

- **iOS no existe todavía**: `apps/mobile-native/ios` está vacío. Es el siguiente bloque grande.
- **CI móvil**: faltan los workflows de Android e iOS (`.github/workflows/mobile-*.yml`).
- Sin revisión adversaria de los cinco módulos: compilan y están conectados, pero nadie los ha
  auditado pantalla por pantalla.
- `EventsApi.executive()` está tipado contra un DTO que no coincide con lo que devuelve
  `metrics/executive` (la API manda `kpis:{grossRevenue:{value,...}}`, el DTO espera campos planos).
  Moshi no revienta pero deja todo en null; la consola lo detecta y lo dice sin inventar cifras.
  Arreglo: cambiar el tipo de retorno a `ResponseBody` y leerlo con `JsonMaps`, o rehacer el DTO.
- `EventsApi.platformOverview()`, `.order()`, `.refund()` y `.salesPace()` no mandan
  `organizationId` / `from` / `to`, que el backend sí acepta. Sin ellos, un SUPER_ADMIN sin
  organización en el token recibe 400 al abrir el detalle de una orden.
- **47 errores TS preexistentes** en `admin.service.ts`, `admin.controller.ts`, `access.service.ts`
  y `willcall.service.ts`, de merges del 04-09. El Dockerfile los tolera (`noEmitOnError:false`).
  No son míos: el protocolo dice preguntar, no arreglar.
- Migración RBAC prod; filtrado por `eventId`; Agent 6.

## No tocar

- `tools/print-bridge` y el workspace de evento web: trabajo vivo de otro agente.
- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `git reset --hard` / `git checkout --` / `git clean` / `git stash drop`.
- No migraciones en producción sin respaldo y luz verde de Adam.



```

Arsenal: C:\Users\adpoz\Projects\ai-oss-2026
Protocolo: C:\dev\scripts\ai-os\FUSION-PROTOCOL.md
Fleet: pwsh -File C:\dev\scripts\ai-os\fleet.ps1
