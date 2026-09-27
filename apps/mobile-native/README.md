# App nativa de ExperienceBT

Dos aplicaciones nativas —Android en Kotlin/Compose, iOS en Swift/SwiftUI—
contra la misma API que la web (`https://admin.experiencebt.com.mx/api/v1/`).
No hay WebView envolviendo la web: las pantallas son nativas porque el trabajo
real de este producto pasa en la puerta y en la taquilla, con la mano ocupada,
la pantalla al sol y la red intermitente.

```
apps/mobile-native/
  android/     Kotlin + Jetpack Compose   applicationId mx.experiencebt.mobile
  ios/         Swift + SwiftUI            bundle       mx.experiencebt.mobile.ExperienceBTApp
  README.md    este fichero
```

Lo que las mueve vive fuera de esta carpeta:

| Qué | Dónde |
|---|---|
| Emulador y publicación en Play | `scripts/mobile/preview-android-emulator.ps1`, `scripts/mobile/build-play-aab.ps1` |
| Firma y secretos de iOS | `scripts/mobile/crear-certificado.ps1`, `scripts/mobile/subir-secretos.ps1` |
| Comprobación estática de Swift | `scripts/mobile/ios-static-check.py` |
| Integración continua | `.github/workflows/mobile-android.yml`, `mobile-ios.yml`, `mobile-ios-testflight.yml` |

Ni Firebase, ni Google Maps, ni paquetes de terceros en iOS. No hay
`google-services.json` que colocar ni ninguna clave de API que configurar: si
un guion te pide una, está mal.

---

## La regla: iOS se compila en CI desde el primer PR

**Ningún cambio de Swift entra a la rama sin que `xcodebuild` lo haya
compilado.** No es una recomendación, es lo que hace `mobile-ios.yml` en cada
empujón y en cada PR que toque `apps/mobile-native/ios/**`.

El motivo tiene nombre y fecha. En NEXARA —el proyecto hermano de donde viene
toda esta cadena— el único flujo que tocaba iOS era el de TestFlight, y ese
exige seis secretos de Apple que tardaron semanas en existir. Mientras tanto el
árbol de Swift creció hasta **45.000 líneas sin compilarse ni una sola vez**.
El día que por fin se compiló, el primer intento sacó:

- cinco tipos declarados dos veces a nivel de fichero (`invalid redeclaration`,
  que además tumba la compilación entera del objetivo, no solo su fichero);
- una llave sobrante que cerraba un `struct` antes de tiempo y dejaba dos
  modificadores de vista colgando fuera;
- un objetivo de despliegue (iOS 16) incompatible con APIs que ya se usaban en
  27 ficheros sin una sola guarda `@available`.

Nada de eso se arregla en una tarde, y ninguno de los tres se habría escrito si
el primer PR hubiera pasado por un compilador.

Compilar **no** cuesta nada ni exige cuenta de Apple: con el SDK del simulador y
la firma desactivada (`CODE_SIGNING_ALLOWED=NO`), `xcodebuild` comprueba los
tipos de todo el árbol. Solo firmar y subir necesita los 99 USD al año.

Antes de abrir el PR, desde Windows y en dos segundos:

```powershell
pnpm mobile:ios:check
```

Eso corre `scripts/mobile/ios-static-check.py`, que caza sin Mac lo que más se
rompe cuando varios agentes escriben en paralelo: delimitadores desbalanceados,
tipos redeclarados entre ficheros, `extension` sobre tipos que no existen y
claves del catálogo de módulos que el router no resuelve. **No sustituye a
`xcodebuild`**: no comprueba tipos ni firmas de función. Es el aviso barato; el
veredicto lo da CI en macOS.

El guion espera encontrar el catálogo y el router en:

```
ios/ExperienceBTApp/Catalog/ModuleCatalog.swift
ios/ExperienceBTApp/UI/Modules/ModuleRouter.swift
```

Si se mueven, los busca por nombre de fichero antes de rendirse, y si no
reconoce la forma del router lo dice en vez de inventarse huérfanos.

---

## Android en el emulador

Requisitos: **JDK 17** —el que fija el módulo (`jvmTarget = 17`) y el que usa
CI—, Android Studio con *Android SDK Command-line Tools* y *Android Emulator*, y
`pwsh`.

```powershell
pnpm mobile:android:preview
```

El guion crea el AVD si no existe (Pixel 6, API 34), lo arranca, espera al
arranque real del sistema, compila e instala `installDebug` y abre la app.

| Opción | Para qué |
|---|---|
| `-ApiProd` | Compila el APK de depuración contra `https://admin.experiencebt.com.mx/api/v1/` en vez de contra tu máquina. Útil para capturas. |
| `-SkipBuild` | Solo arranca el emulador y abre la app ya instalada. |
| `-NoLaunch` | Instala pero no abre. |
| `-SystemImage "system-images;android-36;google_apis;x86_64"` | Probar contra el `targetSdk` real. |

Dos detalles que se pagan caros si no se saben:

- **El APK de depuración se instala como `mx.experiencebt.mobile.debug`**, por
  el `applicationIdSuffix = ".debug"` del `build.gradle.kts`. Convive con el de
  producción en el mismo teléfono. La clase de la actividad **no** lleva el
  sufijo: sigue siendo `mx.experiencebt.mobile.MainActivity`. Lanzarla con el
  identificador equivocado da `Activity class does not exist`.
- **`10.0.2.2` es tu máquina vista desde el emulador.** Por eso la compilación
  de depuración apunta a `http://10.0.2.2:4000/api/v1/`: levanta la API local
  con `pnpm dev:api` antes de iniciar sesión, o usa `-ApiProd`.

Si hay un teléfono conectado por USB, el guion lo detecta y instala ahí en vez
de arrancar el emulador.

Para iterar la interfaz sin reinstalar: abre `apps/mobile-native/android` en
Android Studio y usa *Run* sobre el mismo emulador (Live Edit / Apply Changes).

Enlaces profundos, para entrar directo a una pantalla:

```powershell
adb shell am start -a android.intent.action.VIEW -d "experiencebt://taquilla"
adb shell am start -a android.intent.action.VIEW -d "experiencebt://evento/<id>/acceso"
```

### Publicar en Google Play

```powershell
# La primera vez: crea el keystore de subida y el key.properties.
pwsh -File "scripts\mobile\build-play-aab.ps1" -CreateKeystore

# Cada publicación: sube el versionCode y compila el bundle firmado.
pwsh -File "scripts\mobile\build-play-aab.ps1" -BumpVersionCode
```

`pnpm mobile:android:play-aab` hace lo mismo sin argumentos (recompila con la
versión que ya esté declarada). Para pasarle opciones, llama al guion directo:
así no hay que pelearse con cómo reenvía pnpm los argumentos de una sola raya.

Tres cosas que el guion hace por ti y que conviene entender:

1. **Borra el AAB anterior antes de compilar.** Si la compilación falla no queda
   un bundle viejo en disco al que subir por equivocación.
2. **Exige subir el `versionCode`.** Play no reutiliza uno nunca, ni siquiera de
   un bundle que se descartó sin publicar. El número vive en
   `android/gradle.properties`.
3. **Archiva el `mapping.txt`** en `apps/mobile-native/play-releases/`. El AAB ya
   lo lleva dentro para Android Vitals, pero esa copia es lo único que permite
   desofuscar a mano un stack trace que llegue por soporte meses después.

El `key.properties` y el `.jks` **no entran al repositorio** (están en el
`.gitignore` del módulo). Si se pierden, no se puede volver a actualizar la app
en Play: respáldalos fuera de la máquina el mismo día que los generes.

Antes de promover a producción, prueba el AAB **minificado** en un teléfono real
(`bundletool build-apks --local-testing`). El APK de depuración no pasa por R8,
así que no prueba las reglas de ProGuard: los modelos de Moshi son justo lo que
se rompe ahí y en depuración no se nota.

---

## Publicar iOS sin Mac

No se evita macOS: se evita **comprar** una Mac. Compilar y firmar un `.ipa` solo
lo hace la cadena de Xcode, así que se alquila esa máquina por minutos —el
runner `macos-15` de GitHub Actions— y se le da todo masticado.

| Concepto | Coste |
|---|---|
| Apple Developer Program | **99 USD/año.** Inevitable: sin esto no hay TestFlight ni App Store. |
| Runner de macOS | Minutos de GitHub Actions (gratis en repositorios públicos; en privados consume cuota). |
| Certificados, perfiles y subida | 0 — OpenSSL y `altool`. |
| Mac alquilada, Codemagic, fastlane, Expo | 0 — no se usa ninguno. |

### Fase 1 — una vez, y solo lo puede hacer una persona

1. **Alta en el Apple Developer Program.** Apunta el **Team ID** (10 caracteres,
   esquina superior derecha de developer.apple.com).
2. **Clave de la API de App Store Connect**
   (<https://appstoreconnect.apple.com/access/integrations/api>): genérala con
   rol *App Manager*, descarga el `AuthKey_XXXXXXXXXX.p8` —**solo se puede
   descargar una vez**— y déjalo sin renombrar en
   `C:\dev\secrets\experiencebt-ios`. Apunta el **Issuer ID** (el UUID de encima
   de la tabla). Esta clave es lo que sustituye a "iniciar sesión en Xcode".
3. **Certificado de distribución, desde Windows.** Keychain Access no hace
   magia: genera una petición de firma con OpenSSL por debajo, y eso se hace
   igual aquí.

   ```powershell
   cd "C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app\scripts\mobile"
   .\crear-certificado.ps1 -Paso csr -Correo "TU_APPLE_ID@dominio.com"
   ```

   Sube el `.csr` a
   <https://developer.apple.com/account/resources/certificates/add> eligiendo
   **Apple Distribution** (no *Development*), descarga el `.cer` donde el guion
   te diga, y:

   ```powershell
   .\crear-certificado.ps1 -Paso p12 -ClaveP12 "una-clave-larga-que-guardes"
   ```

   La clave privada se queda en `C:\dev\secrets\experiencebt-ios` y no entra
   nunca al repositorio.
4. **Registra el identificador y da de alta la app**, en ese orden: el
   formulario de app nueva solo ofrece identificadores que ya existan.
   - Identificador: tipo *App IDs* → *App*, **Explicit**,
     `mx.experiencebt.mobile.ExperienceBTApp`.
   - App: <https://appstoreconnect.apple.com/apps> → **+** → iOS, con ese
     identificador.
5. **Carga los seis secretos.**

   ```powershell
   .\subir-secretos.ps1 -Repo <owner>/<repo>
   ```

   `-Repo` **no tiene valor por omisión** y es deliberado: este proyecto todavía
   no declara un remoto de GitHub conocido, y un valor inventado subiría un
   certificado de firma a un repositorio ajeno. Si esta copia de trabajo ya
   tiene remoto configurado, el guion se lo pregunta a `gh` y te lo enseña antes
   de usarlo; si no, se detiene y te pide el valor.

   Los seis: `IOS_DIST_CERT_P12`, `IOS_DIST_CERT_PASSWORD`, `IOS_TEAM_ID`,
   `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY`.

### Fase 2 — cada envío

```powershell
gh workflow run mobile-ios-testflight.yml --repo <owner>/<repo> -f version=1.0.0 -f subir=true
```

O desde la pestaña *Actions*. El flujo comprueba los seis secretos en el primer
medio minuto (un secreto que falta se manifiesta si no veinte minutos después
como un error de firma ilegible), genera el proyecto con XcodeGen, importa el
certificado en un llavero temporal, archiva en Release, exporta el `.ipa`, lo
**valida** contra App Store Connect —eso detecta casi todos los rechazos sin
consumir un número de construcción— y solo entonces lo sube.

`mobile-ios-testflight.yml` se dispara **solo a mano** (`workflow_dispatch`).
Añadirle un disparador `push` o `pull_request` dejaría que cualquiera que pueda
abrir un PR ejecutase pasos con el certificado de distribución cargado en el
llavero del runner. No se toca.

El `ExperienceBTApp.xcodeproj` **no se versiona**: la única definición del
proyecto es `ios/project.yml`, y XcodeGen lo genera dentro del runner.

---

## Arquitectura

Un login y, desde ahí, cuatro superficies (`access/Surface.kt`).

```
login → hub ─┬─ platform      operador de plataforma: todos los clientes
             ├─ event/{id}    consola del evento
             ├─ access/{id}   puerta: cámara y veredicto
             └─ pos/{id}      taquilla: venta, will call, corte
```

Dónde aterriza cada quien lo decide `SurfaceResolver`, y el orden importa: el
operador de plataforma va a su consola; quien solo escanea o solo vende entra
directo a su oficio si tiene un evento, y elige evento si tiene varios; el resto
cae en el hub; y quien no tiene ninguna asignación ve una pantalla que lo dice,
nunca una en blanco. Los permisos **dentro** de cada evento no se deciden ahí:
los trae `EventCard.permissions` y los filtra `ModuleCatalog`.

Capas del lado Android (`android/app/src/main/java/mx/experiencebt/mobile/`):

| Paquete | Qué resuelve |
|---|---|
| `core/net` | Un solo cliente HTTP. El token se inyecta por lambda, no por valor, así que el renovado surte efecto sin reconstruir nada; el 401 se intercepta en un único sitio. `ApiErrors` traduce cada código a una frase en español —nunca se enseña un `HTTP 403` crudo. |
| `core/session` | Sesión, refresco y `bootstrap` (quién eres, qué eventos y qué permisos). |
| `core/model` | DTOs de la API. |
| `core/offline` | Cola de mutaciones críticas de puerta y taquilla, cada una con su `idempotencyKey`: es lo que hace seguro reintentar cuando vuelve la red. |
| `core/scan` | Repositorio de escaneo y sincronización de la cola. |
| `core/pos` | Turno de taquilla, carrito y corte. |
| `core/print` | Impresora térmica por Bluetooth clásico (SPP) con ESC/POS. |
| `core/team` | Aritmética de permisos, idéntica a `effective-permissions.ts` de la API: rol → organización → evento. Es vista previa, no autoridad: lo que se guarda lo recalcula el servidor. |
| `catalog` | Catálogo de módulos, espejo de `apps/admin/components/shell/nav-config.ts`. Cada módulo declara qué permiso exige y la interfaz solo pinta lo que el usuario puede usar. |
| `ui/theme` | Marca: negro, blanco y plata, tema oscuro fijo. Ningún color literal fuera de aquí. |

El catálogo es el contrato de paridad: **la misma clave de módulo tiene que
existir en Android y en iOS**, y tiene que estar enrutada en los dos. Una clave
en el catálogo sin caso en el router compila perfectamente y produce el peor de
los fallos: el usuario ve el módulo en el menú, lo toca, y no se abre nada. Por
eso `ios-static-check.py` lo comprueba en cada PR.

---

## Matriz de paridad Android / iOS

Las claves salen del catálogo (`catalog/ModuleCatalog.kt`). La columna de iOS es
el fichero espejo que debe resolver esa misma clave; quien manda sobre el estado
real es `pnpm mobile:ios:check` y el flujo `mobile-ios.yml`, no esta tabla.

### Consola del evento

| Clave | Módulo | Android | iOS (espejo) |
|---|---|---|---|
| `overview` | Resumen | `ui/event/EventOverviewScreen.kt` | `UI/Event/EventOverviewView.swift` |
| `schedule` | Fechas y funciones | `ui/event/EventScheduleScreen.kt` | `UI/Event/EventScheduleView.swift` |
| `orders` | Órdenes | `ui/event/EventOrdersScreen.kt` | `UI/Event/EventOrdersView.swift` |
| `channels` | Canales | `ui/event/EventChannelsScreen.kt` | `UI/Event/EventChannelsView.swift` |
| `boxoffices` | Taquillas | `ui/event/EventBoxOfficesScreen.kt` | `UI/Event/EventBoxOfficesView.swift` |
| `pos` | Vender | `ui/pos/PosNavHost.kt` | `UI/Pos/PosRootView.swift` |
| `reports` | Reportes | `ui/event/EventReportsScreen.kt` | `UI/Event/EventReportsView.swift` |
| `zones` | Zonas y aforo | `ui/event/EventZonesScreen.kt` | `UI/Event/EventZonesView.swift` |
| `scan` | Control de acceso | `ui/access/ScanScreen.kt` | `UI/Access/ScanView.swift` |
| `team` | Usuarios y permisos | `ui/team/TeamScreen.kt` | `UI/Team/TeamView.swift` |
| `roles` | Roles personalizados | `ui/team/RolesScreen.kt` | `UI/Team/RolesView.swift` |
| `audit` | Auditoría | `ui/event/EventAuditScreen.kt` | `UI/Event/EventAuditView.swift` |
| `public` | Página pública | `ui/web/PublicPageScreen.kt` | `UI/Web/PublicPageView.swift` |
| `domains` | Dominio | `ui/event/EventDomainsScreen.kt` | `UI/Event/EventDomainsView.swift` |
| `settings` | Configuración | `ui/event/EventSettingsScreen.kt` | `UI/Event/EventSettingsView.swift` |

### Plataforma

| Clave | Módulo | Android | iOS (espejo) |
|---|---|---|---|
| `home` | Inicio | `ui/platform/PlatformHomeScreen.kt` | `UI/Platform/PlatformHomeView.swift` |
| `clients` | Clientes | `ui/platform/PlatformClientsScreen.kt` | `UI/Platform/PlatformClientsView.swift` |
| `events` | Eventos | `ui/platform/PlatformEventsScreen.kt` | `UI/Platform/PlatformEventsView.swift` |
| `orders` | Órdenes | `ui/platform/PlatformOrdersScreen.kt` | `UI/Platform/PlatformOrdersView.swift` |
| `payouts` | Liquidaciones | `ui/platform/PlatformPayoutsScreen.kt` | `UI/Platform/PlatformPayoutsView.swift` |
| `reports` | Reportes | `ui/platform/PlatformReportsScreen.kt` | `UI/Platform/PlatformReportsView.swift` |
| `audit` | Auditoría | `ui/platform/PlatformAuditScreen.kt` | `UI/Platform/PlatformAuditView.swift` |
| `team` | Operadores | `ui/team/TeamScreen.kt` (con `eventId = null`) | `UI/Team/TeamView.swift` |

### Capacidades que no son módulos

| Capacidad | Android | iOS |
|---|---|---|
| Cámara y lectura de QR | CameraX + ML Kit (`ui/access/QrCamera.kt`) | `AVCaptureMetadataOutput` (sin dependencias externas) |
| Cola sin conexión | `core/offline/OfflineQueue.kt` | equivalente en `Data/` |
| Impresión de boleto | Bluetooth SPP + ESC/POS (`core/print/`) | `ExternalAccessory` o AirPrint, según el hardware que se certifique |
| Biometría | `androidx.biometric` | `LocalAuthentication` |
| Almacén de credenciales | `security-crypto` + DataStore | Keychain |

Las dos aplicaciones hablan con la misma API y mandan la cabecera
`X-Client-Platform` (`android` / `ios`), que el backend usa para distinguir
clientes nativos.

---

## Qué se comprueba solo

| Flujo | Cuándo | Qué hace |
|---|---|---|
| `mobile-android.yml` | push y PR que toquen `apps/mobile-native/android/**` | JDK 17, SDK de Android, `./gradlew assembleDebug --no-daemon` y sube el APK como artefacto. |
| `mobile-ios.yml` | push y PR que toquen `apps/mobile-native/ios/**` | `ios-static-check.py` en Ubuntu y `xcodebuild` para simulador en `macos-15`, sin firmar. |
| `mobile-ios-testflight.yml` | **solo a mano** | Archiva, firma, valida y sube a TestFlight. |

Ninguno de los tres firma nada de Android: la firma de Play necesita el keystore
local y se hace desde Windows, a conciencia y con la persona delante.
