# EXPERIENCE — Implementation Master Plan

**Fecha:** 2026-09-08 · **Autor del turno:** claude-code · **Rama:** `main`
**Alcance:** convertir ExperienceBT en un sistema operativo de eventos: un login, multi-cliente, multi-evento, RBAC dinámico con alcance por evento, web + Android nativo + iOS nativo con paridad funcional real.

Este documento es el resultado de la **Fase 0 (auditoría)** y la **Fase 1 (arquitectura)**. Todo lo que afirma sobre el estado actual está medido en el código, no recordado. Las rutas son relativas a la raíz del monorepo.

---

## 0. Resumen ejecutivo

| Pregunta | Respuesta corta |
|---|---|
| ¿Qué existe? | Monorepo TS (NestJS + Prisma + Next 15 ×5) maduro: eventos, inventario, taquilla POS, control de acceso, métricas, multi-tenant por host. Web desplegada en Hetzner para el cliente `terror`. |
| ¿Qué falta para el objetivo? | **(1)** sesión apta para móvil (refresh era solo cookie) · **(2)** alcance por evento y permisos por usuario (no existían en ninguna capa) · **(3)** roles personalizados · **(4)** apps nativas · **(5)** workspace de evento con navegación jerárquica en la web · **(6)** offline en puerta · **(7)** push. |
| ¿Qué se hizo en este turno? | (1), (2), (3) en backend con migración aditiva; endpoint `GET /mobile/bootstrap`; API de equipo/roles; **guard que hace cumplir el alcance en la API** (no solo esconder botones); esqueleto Android compilable (38 archivos: red, sesión con renovación, cola offline, resolutor de perfil, catálogo, design system, login, hub, rutas); espejo iOS y CI en curso por agentes; fix del sidebar web (títulos invisibles). |
| ¿Qué NO se hizo? | Aplicar la migración a producción (requiere respaldo y luz verde de Adam), push (no hay proyecto Firebase/APNs), Bluetooth iOS completo, analytics con gráficas, auditoría de seguridad formal, QA de producto. Ver §9. |

---

## 1. Arquitectura actual (medida)

### 1.1 Repos y despliegue

```
EXPERIENCEBT-app (pnpm workspaces + turbo)
├── apps/api           NestJS 11 · Prisma 6 · Postgres · Redis/Bull · JWT (HS256) · prefijo global /api/v1
├── apps/admin         Next 15 · panel: platform_admin / event_admin / event_manager / event_access (por Host)
├── apps/web           Next 15 · storefront público del tenant ({slug}.experiencebt.com.mx)
├── apps/taquilla      Next 15 · POS web (Web Serial USB + puente de red para impresora)
├── apps/corporate     Next 15 · apex experiencebt.com.mx
├── apps/worker        colas (correo, PDF)
├── apps/registro-*    segundo backend (FICTI, API key) — fuera de este plan
├── packages/database  schema.prisma (1.8k líneas), 11 migraciones
├── packages/shared    host-routing (parseExperienceHost), surface-brand, contratos
└── apps/mobile-native NUEVO en este turno: android/ (Kotlin+Compose) · ios/ (Swift+SwiftUI)
```

**Producción:** Hetzner `5.78.215.109` (Traefik, 8 contenedores `ebt-*`). La API **no tiene host propio**: se enruta por `PathPrefix(/api)` en cada dominio del producto → base efectiva `https://admin.experiencebt.com.mx/api/v1/`. `demo.`/`panel.` (FICTI) viven en DigitalOcean y **no se tocan**.

### 1.2 Identidad y aislamiento (antes de este turno)

- `User.role` enum: `CUSTOMER SCANNER ARTIST TAQUILLA VENUE_MANAGER PROMOTER ADMIN SUPER_ADMIN`.
- Permisos: **mapa estático en código** (`role-permissions.ts`), 15 permisos `x:y`.
- Aislamiento: **solo por organización** (`TenantContextService` + `assertOrganization()` en cada servicio). Un TAQUILLA veía todos los eventos de su org.
- Sesión: access 15 min + refresh 30 días **en cookie HttpOnly + CSRF**. `POST /auth/refresh` leía solo la cookie → **imposible renovar desde nativo**.
- `RolesGuard`: jerárquico por rango (`@Roles('SCANNER')` deja pasar a PROMOTER); el freno real es `@Permissions`.
- Sin modelo de dispositivos, sin push, sin registro de escáneres, sin offline de admisión (solo POS), sin códigos de error tipados en denegaciones de puerta.

### 1.3 Superficie de API relevante (verificada)

| Módulo | Prefijo | Para la app |
|---|---|---|
| auth | `/auth` | login · refresh · me · logout · revoke-all |
| access | `/access`, `/venues/:id/access-zones` | `POST /access/scan` (Idempotency-Key), zonas, latencia, reportes |
| taquilla-pos | `/taquilla` | terminal/init, session start/end/cash-drop/handoff, holds, checkout, receipt (JSON), willcall, manager-pin, offline sync |
| event-management / scheduling | `/events/manage`, `/events/schedule` | hub del evento, búsqueda, calendario, ventanas, fases, reschedule, cancel |
| channel-management | `/channels/:eventId` | configure, allocate, health, analytics |
| metrics / analytics / reporting | `/metrics`, `/analytics`, `/reports` | executive, sales-pace, access/live, timeseries, alerts, export CSV, SSE realtime |
| admin | `/admin` | orders, payouts, platform/overview, platform/clients, terminals |
| organization | `/organization/:id` | team (invite/update), audit |
| **mobile (nuevo)** | `/mobile` | bootstrap · permissions/catalog · team (CRUD con alcance) · roles (CRUD) |

**Tiempo real:** solo 2 SSE (`inventory/:id/stream` público 3 s; `reports/.../stream` autenticado 10 s). Sin WebSocket.
**Paginación:** cuatro convenciones (`cursor`, `offset`, `take/skip`, `page/pageSize`), ninguna devuelve `total`/`hasMore`.
**Errores:** uniformes `{statusCode, message, correlationId}`.

### 1.4 Deuda y hallazgos de la auditoría

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | `nest build` falla en HEAD con **47 errores TS** en `admin.service.ts`, `admin.controller.ts`, `access.service.ts`, `willcall.service.ts` (merges de Cursor 04-09). El Dockerfile los tolera (`noEmitOnError:false`) | Alta | **Para Adam/Cursor.** No tocado (protocolo de relevo: contradice el RELEVO). |
| 2 | Sidebar del admin: títulos de grupo como cajas vacías. Causa: 5 variables `--shell-sidebar-*` usadas 35 veces y nunca declaradas + `<button>` sin reset (cara gris por defecto) | Media | **Corregido** (`globals.scss`, `shell.module.scss`). |
| 3 | Banner de instalación con marrón/crema de Pumpkin en el defecto y `color` duplicado | Baja | **Corregido.** |
| 4 | Ruta `GET /access/events/:eventId/zones` declarada dos veces; gana la versión sin `@Permissions` | Media | Documentado; resolver al fijar contrato de puerta. |
| 5 | `LoginProtectionService` en memoria (no distribuido) | Media | Documentado. |
| 6 | Denegaciones de puerta sin `errorCode` tipado | Media | La app clasifica por texto (`AccessRepository`). Propuesto `errorCode` en backend (§6). |
| 7 | `GET /metrics/access/live` exige `analytics:read` → un SCANNER no ve aforo | Media | La app lo pide y oculta el panel si 403. Propuesto endpoint ligero (§6). |
| 8 | `tenant/current` resuelve por `Host`; sin `by-slug` | Baja para la app (usa bootstrap) | — |
| 9 | Swagger apagado en prod, sin `openapi.json` versionado, DTOs de salida sin `@ApiResponse` | Baja | Codegen no viable; DTOs a mano. |
| 10 | Storefront terror publica fechas `TODO(confirmar operador)` | **Comercial** | Para Adam. |
| 11 | BREVO/SMTP y Mercado Pago vacíos en Hetzner | **Bloquea venta** | Para Adam. |

---

## 2. Arquitectura objetivo

### 2.1 Modelo de identidad y permisos

```
UserRole (enum)  →  rango jerárquico (RolesGuard) + base de permisos por defecto
AccessRole       →  rol personalizado por organización: SUSTITUYE la base del enum       [NUEVO]
UserAccessPolicy →  grants/revokes por usuario, válidos en toda la org                    [NUEVO]
EventAssignment  →  usuario ↔ evento, con grants/revokes y estación                      [NUEVO]
User.eventScoped →  true = solo alcanza eventos asignados (false = comportamiento previo) [NUEVO]

permisos efectivos:
  base   = accessRole.permissions | ROLE_PERMISSIONS[role]
  org    = base + policy.grants  − policy.revokes
  evento = org  + assign.grants  − assign.revokes
  (SUPER_ADMIN: base sin afinar, siempre)
```

**Cumplimiento en la API (no solo UI):**
- `JwtStrategy` calcula `permissions` y `eventScoped` con la fila fresca en **la misma consulta** que ya hacía → cero viajes extra; cambios de permiso surten efecto en la siguiente petición.
- `RolesGuard` usa `request.user.permissions` (efectivos) en vez del mapa del enum.
- `EventScopeGuard` (compuesto dentro de `JwtAuthGuard`, así cubre TODAS las rutas protegidas): si `eventScoped` y la ruta/query/body trae `eventId` sin asignación → **403**.
- Aislamiento por organización: sin cambios (ya era robusto).

### 2.2 Sesión

- Web: sin cambios (cookie HttpOnly + CSRF).
- Nativo: cabecera `X-Client-Platform: android|ios` → login/refresh devuelven `refreshToken` + `expiresIn` en el body; `POST /auth/refresh {refreshToken}` sin CSRF (quien conoce el token ya probó lo que el CSRF prueba). Renovación serializada en cliente (la API mata todas las sesiones ante reuso del refresh).

### 2.3 Superficies y navegación

```
                     ┌──────────── /login (único) ────────────┐
                     │  GET /mobile/bootstrap → perfil + eventos + permisos por evento
                     └───────────────────┬─────────────────────┘
        ┌───────────────┬────────────────┼────────────────┬──────────────────┐
   PLATFORM         EVENTS HUB      EVENT WORKSPACE     ACCESS            POS
 (SUPER_ADMIN)   (PROMOTER/ADMIN/  (por evento; módulos  (SCANNER, o      (TAQUILLA, o
 todos los       VENUE_MANAGER)    filtrados por permisos quien tenga      quien tenga
 clientes y      mis eventos       DENTRO del evento)    ticket:scan)     order:write)
 eventos                              ├ overview · fechas · órdenes
                                      ├ canales · taquillas · reportes
                                      ├ zonas/aforo · control de acceso
                                      ├ usuarios/permisos · roles · auditoría
                                      └ página pública (embebida) · dominio · config
```

Reglas de aterrizaje (`SurfaceResolver`, idéntico en Kotlin y Swift): plataforma → PLATFORM; SCANNER/TAQUILLA con **un** evento → directo a su oficio; con varios → elige evento; resto → hub. Nunca una pantalla en blanco: sin eventos ⇒ estado "sin asignaciones" con explicación.

Migas de pan: `Experience / Eventos / Festival XYZ / Ventas`. Salir de una superficie hace `popUpTo` inclusive: "atrás" desde el hub nunca reentra al evento.

Deep links: `experiencebt://plataforma` · `experiencebt://evento/{id}[/{módulo}]` · `experiencebt://evento/{id}/acceso` · `experiencebt://evento/{id}/taquilla`. Se guardan hasta que hay sesión; si no hay permiso, la API responde 403 y la pantalla lo muestra.

### 2.4 Apps nativas

| | Android | iOS |
|---|---|---|
| Stack | Kotlin 2.1 · Compose (BOM 2025.02) · Retrofit/Moshi · EncryptedSharedPreferences · CameraX + ML Kit · Bluetooth clásico SPP (ESC/POS) | Swift 5.9 · SwiftUI · URLSession · Keychain · AVFoundation · CoreBluetooth (ESC/POS) |
| Toolchain | Gradle 9 / AGP 8.13 (mismo que NEXARA; cache local) | XcodeGen `project.yml`; build en `macos-15` de GitHub Actions; **sin Mac** |
| Estructura | `core/{net,session,model,api,offline}` · `access/` · `catalog/` · `nav/` · `ui/{theme,components,auth,hub,platform,event,access,pos,team,web}` | espejo 1:1 |
| Offline | cola JSON con `Idempotency-Key` por operación; estado ONLINE/OFFLINE/SYNCING/SYNCED siempre visible | igual |
| Paridad | mismo contrato (`/mobile/bootstrap`, mismos DTOs), mismo `SurfaceResolver`, mismo `ModuleCatalog` | igual |

### 2.5 Web (admin)

> **IA audit (GLOBAL vs EVENT):** ver [`docs/EXPERIENCE-WEB-IA.md`](./EXPERIENCE-WEB-IA.md) — route map, gaps, target URLs, file locks Agents 2–9.

- Workspace de evento **dentro** de `admin.experiencebt.com.mx`: `/events/[eventId]/{overview,schedule,orders,channels,boxoffices,zones,access,team,roles,audit,public,domain,settings}` con migas, event switcher y "volver a plataforma".
- Sidebar rehecho: dos niveles (global / evento), colapsable, filtrado por permisos efectivos (los trae `GET /mobile/bootstrap`, que la web también puede usar).
- Página pública embebida (`<iframe>` del storefront; ya se permite: `admin` no lleva `frameDeny`).

---

## 3. Módulos y matriz de paridad

Leyenda: ✅ hecho en este turno · 🔧 en curso por agente · ⏳ siguiente fase · — no aplica al rol

| Módulo | Roles | Backend | Web | Android | iOS |
|---|---|---|---|---|---|
| Login único + bootstrap | todos | ✅ | (usa cookie) | ✅ | 🔧 |
| Renovación de sesión nativa | todos | ✅ | — | ✅ | 🔧 |
| Hub por perfil / aterrizaje directo | todos | ✅ | ⏳ | ✅ | 🔧 |
| Consola de plataforma (todos los eventos/clientes) | SUPER_ADMIN | existente | existente | 🔧 | 🔧 |
| Workspace de evento (módulos por permiso) | ADMIN/PROMOTER/VM | existente | 🔧 | 🔧 | 🔧 |
| Fechas y funciones | event:read/write | existente | existente | 🔧 | 🔧 |
| Órdenes | order:read | existente | existente | 🔧 | 🔧 |
| Canales | event:read/write | existente | existente | 🔧 | 🔧 |
| Taquilla: terminal, turno, venta, will call, corte | order:write | existente | existente | 🔧 | 🔧 |
| Impresora térmica Bluetooth (ESC/POS) | TAQUILLA | — | (USB/puente) | 🔧 | 🔧 |
| Control de acceso: escáner, zonas, aforo, historial | ticket:scan | existente | existente | 🔧 | 🔧 |
| Offline de puerta (cola + idempotencia) | SCANNER | dedup existente | ⏳ | 🔧 | 🔧 |
| Usuarios con alcance por evento y permisos | role:write | ✅ | ⏳ | 🔧 | 🔧 |
| Roles personalizados | role:write | ✅ | ⏳ | 🔧 | 🔧 |
| Auditoría | audit:read | existente | existente | 🔧 | 🔧 |
| Página pública embebida | event:read | — | 🔧 | 🔧 (Custom Tabs) | 🔧 (SFSafariVC) |
| Dominio / subdominio | tenant:manage | existente | existente | ⏳ | ⏳ |
| Analytics con gráficas | analytics:read | existente | existente | ⏳ | ⏳ |
| Push | todos | ⏳ (sin Firebase/APNs) | — | ⏳ | ⏳ |

---

## 4. Modelos y migraciones

**Migración `20260908120000_event_scoped_access`** (aditiva, sin reescritura de filas):

```
ALTER TABLE "User" ADD COLUMN "eventScoped" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "accessRoleId" TEXT;                    -- FK → AccessRole (SET NULL)
CREATE TABLE "UserAccessPolicy" (userId UNIQUE, grants TEXT[], revokes TEXT[], note, …)
CREATE TABLE "EventAssignment"  (userId, eventId, organizationId, grants[], revokes[], station, createdById, UNIQUE(userId,eventId))
CREATE TABLE "AccessRole"       (organizationId, name, description, permissions[], UNIQUE(organizationId,name))
```

**Compatibilidad:** toda cuenta existente conserva exactamente su alcance (`eventScoped=false`, sin política, sin rol personalizado ⇒ mapa del enum, como antes).

**Procedimiento de aplicación en producción (Adam):**
1. `docker exec ebt-db pg_dump -U … > respaldo-$(date).sql` (obligatorio).
2. Reconstruir imagen API (`docker/build.sh docker/api.Dockerfile`), `prisma migrate deploy`, recrear `ebt-api`.
3. Smoke: `POST /auth/login` con `X-Client-Platform: android` devuelve `refreshToken`; `GET /mobile/bootstrap` responde; login web sigue igual.

---

## 5. APIs afectadas / nuevas

| Ruta | Cambio |
|---|---|
| `POST /auth/login`, `/register`, `/oauth/*/callback`, `/refresh` | con `X-Client-Platform` devuelven `refreshToken` + `expiresIn` |
| `POST /auth/refresh` | acepta `{refreshToken}` en body (sin CSRF) además de la cookie |
| `GET /mobile/bootstrap` | **nuevo**: usuario, permisos efectivos, org+tema+hosts, eventos alcanzables con permisos por evento y URL pública |
| `GET /mobile/permissions/catalog` | **nuevo**: permisos y roles con etiquetas en español |
| `GET/POST /mobile/team`, `PUT /mobile/team/:id/scope`, `PUT/DELETE /mobile/team/:id/events/:eventId` | **nuevo**: alta con alcance, política, asignaciones |
| `GET/POST/PUT/DELETE /mobile/roles` | **nuevo**: roles personalizados |
| Todas las protegidas | `EventScopeGuard` vía `JwtAuthGuard`; `RolesGuard` con permisos efectivos |

Reglas de seguridad implementadas: nadie concede permisos que no tiene (`assertPolicyWithinActor`); no se asigna un rol de rango superior al propio; un rol personalizado solo se asigna dentro de su org; un evento solo se asigna si pertenece a la org; no se puede dejar a un usuario limitado sin eventos; SUPER_ADMIN no se gestiona desde el tenant; todo auditado (`TEAM_MEMBER_CREATED_WITH_SCOPE`, `EVENT_ASSIGNMENT_*`, `ACCESS_ROLE_*`).

---

## 6. Huecos de backend que la app rodea hoy y conviene cerrar

| Hueco | Rodeo en la app | Cierre propuesto |
|---|---|---|
| Denegación de puerta sin código | clasificación por texto + status | `errorCode: ALREADY_INSIDE \| NOT_INSIDE \| ZONE_FULL \| ZONE_REQUIRED \| INVALID_SIGNATURE \| NOT_FOUND` en `access-presence.ts` |
| Aforo en vivo exige `analytics:read` | 403 ⇒ panel oculto | `GET /access/events/:id/occupancy` con `ticket:scan` |
| Sin registro de escáneres | `scannedBy` = etiqueta de estación | `ScannerDevice` + heartbeat (el método `listDevices` ya existe sin controlador) |
| Offline de puerta sin manifiesto | cola + reintento idempotente; sin validación local | manifiesto por función + firma Ed25519 verificable offline |
| Sin push | — | proyecto Firebase (Android) + `.p8` APNs (iOS) + `MobileDevice` + `POST /mobile/devices` |
| Recibo solo JSON | ESC/POS en cliente | — (correcto en cliente) |

---

## 7. Fases y orden de ejecución

| Fase | Contenido | Estado |
|---|---|---|
| 0 Auditoría | 4 agentes de reconocimiento (auth/RBAC, endpoints, NEXARA Android, NEXARA iOS) + inspección propia | ✅ |
| 1 Arquitectura | este documento | ✅ |
| 2 Auth + RBAC | refresh nativo · alcance por evento · políticas · roles personalizados · guards | ✅ (backend) |
| 3 Event workspace (web) | rutas `/events/[id]/*`, migas, switcher | 🔧 agente web |
| 4 Navegación | sidebar dos niveles, permisos efectivos | 🔧 agente web (fix de cajas vacías ✅) |
| 5 Ventas / Taquilla / Acceso (móvil) | pantallas conectadas a la API existente | 🔧 agentes Android/iOS |
| 6 Usuarios | UI de alcance/permisos/roles | 🔧 agentes |
| 7 Página pública / dominios | embebida en app y web | 🔧 (embebida) · ⏳ (dominios en app) |
| 8 Android | esqueleto ✅ · features 🔧 | |
| 9 iOS | 🔧 | |
| 10 Offline / Bluetooth | cola ✅ · escáner y ESC/POS 🔧 · iOS CoreBluetooth 🔧 | |
| 11 Analytics | ⏳ gráficas | |
| 12 Seguridad | guards ✅ · pruebas de escalada/IDOR ⏳ | |
| 13 QA | smoke por rol ⏳ | |
| 14 Hardening | push, manifiesto offline, errorCode ⏳ | |

**Agentes de este turno (propiedad estricta de archivos, sin commits):**
`ios-core`, `ios-features`, `ci-scripts`, `web-workspace`, `android-platform`, `android-event`, `android-access`, `android-pos`, `android-team`.

---

## 8. Pruebas

- **Backend:** `tsc` limpio en `auth/` y `mobile/`; smoke manual tras deploy (§4).
- **Android:** `./gradlew assembleDebug` verde en cada fase (CI `mobile-android.yml`); emulador con `scripts/mobile/preview-android-emulator.ps1`.
- **iOS:** `xcodebuild -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO` en `macos-15` (CI `mobile-ios.yml`) + `ios-static-check.py` en Ubuntu. Lección de NEXARA: **compilar desde el primer PR**, no acumular 45k líneas sin compilar.
- **Seguridad (fase 12):** usuario `eventScoped` pide evento no asignado ⇒ 403; PROMOTER concede `payment:refund` ⇒ 403; rol personalizado con `order:write` revocado no pasa `@Permissions('order:write')`; refresh reutilizado ⇒ sesiones revocadas.

---

## 9. Lo que queda fuera de este turno y por qué

- **Aplicar la migración en producción**: es una base de datos viva; sin respaldo y confirmación explícita no se toca.
- **Push**: no existe proyecto Firebase ni clave APNs para ExperienceBT. Crearlos es de Adam. La arquitectura queda preparada (cabecera de plataforma, bootstrap con `app.minSupportedVersion`).
- **Dominios desde la app**: el flujo web existe; en móvil se muestra el estado y se enlaza. Editar DNS desde un teléfono no es un caso de uso prioritario.
- **Gráficas**: los endpoints existen; la visualización en Compose/SwiftUI es fase 11.
- **QA formal y auditoría de seguridad**: fases 12-13, una vez las pantallas estén conectadas.
- **Los 47 errores TS de HEAD** son de Cursor y el protocolo de relevo prohíbe "arreglar" el trabajo del otro sin preguntar.
