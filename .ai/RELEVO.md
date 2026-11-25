# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-11-22
- **Rama:** main
- **HEAD:** (ver git log) — Android: KPIs executive aplanados + organizationId en overview/orden/reembolso/sales-pace
- **Tarea:** CONTINUAR noche 22-11 — 1-3 huecos del RELEVO Android + tests. Sin push/deploy.

## 25-11-2026 (claude-code): seeds sin credenciales por omisión

- Se borraron `seed-pumpkin.ts` y el compilado `seed.js` (copia en `C:/dev/secrets/seeders/casadelterror`). `seed-terror`,
  `seed-demo-client` y `seed.ts` piden `SEED_PASSWORD` (y PIN) y se detienen si faltan; `seed.ts` ya no reescribe la
  contraseña de una cuenta existente y ninguno la imprime. Solo sintaxis revisada: aquí no hay dependencias instaladas.
- Sin desplegar. Si las cuentas o el PIN del evento usaban los valores por omisión, cambiarlos en el panel.

## 3 líneas
La consola móvil ya lee de verdad los KPIs de `metrics/executive` (antes Moshi dejaba todo null)
y manda `organizationId` / rango a overview, detalle de orden, reembolso y sales-pace, para que
un SUPER_ADMIN sin org en el token no reciba 400 al abrir una orden.

## Hecho en este turno

### Hueco 1 — `EventsApi.executive` vs forma real de la API
- Retorno cambiado a `ResponseBody`.
- Nuevo `parseExecutiveMetrics`: lee `kpis.{grossRevenue|netRevenue|ticketsSold|averageTicketPrice|ordersCompleted}.value`
  y rellena el DTO plano `ExecutiveMetrics` (con respaldo a campos planos).
- Cableado en `PlatformRepository` y `EventConsoleRepository`.

### Hueco 2 — `organizationId` / `from` / `to` faltantes
- `platformOverview(organizationId)`, `order(..., organizationId)`, `refund(..., organizationId)`.
- `salesPace(..., from, to)`.
- Plataforma: `PlatformHome` pasa org al overview; detalle/reembolso usa `PlatformScope.selected`.
- Evento: detalle/reembolso usa `event.organization.id`.
- Reportes de plataforma pasan el mismo rango ISO a executive y sales-pace.

### Tests
- `ExecutiveMetricsParseTest` 3/3 (anidados, planos, vacío sin inventar).
- `./gradlew :app:testDebugUnitTest --tests …ExecutiveMetricsParseTest` → **BUILD SUCCESSFUL**.

### Nota de proceso
Ollama estaba saturado (~12–19 `implement` de la oleada noche). Se dejó draft en `.ai/drafts/noche22-*`,
ticket local y Apply. No se usó bypass de hook.

## Verificado

- Unit test parse executive: **verde**.
- Compilación Kotlin del módulo app: OK (warnings previos de Locale/Icons AutoMirrored).

## A medias / siguiente

- **iOS sigue vacío** (`apps/mobile-native/ios`).
- CI móvil (`.github/workflows/mobile-*.yml`) pendiente.
- 47 errores TS preexistentes en admin/access/willcall: no tocados (protocolo: preguntar).
- Migración RBAC prod; filtrado por `eventId` en listados admin; Agent 6.
- Revisión adversaria pantalla por pantalla de los cinco módulos Android.

## Paridad

| Plataforma | Estado |
|---|---|
| Web | no aplica (cambio de cliente Android vs contrato API ya existente) |
| API | no aplica (query params / forma `kpis` ya estaban) |
| Android | hecho |
| iOS | no aplica (app iOS aún no existe) |

## No tocar

- `tools/print-bridge` y workspace de evento web.
- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `git reset --hard` / `git checkout --` / `git clean` / `git stash drop`.
- No migraciones en producción sin respaldo y luz verde de Adam.
- Sin push/deploy en este turno (orden de Adam).
