# Publicar ExperienceBT iOS desde Windows, sin Mac

No se evita macOS: se evita **comprar** una Mac. Compilar y firmar un `.ipa` solo
lo hace la cadena de herramientas de Xcode. Lo que hacemos es alquilar esa
máquina por minutos —el runner `macos-15` de GitHub Actions— y darle todo
masticado para que no haga falta que nadie se siente delante.

## Lo que cuesta de verdad

| Concepto | Coste |
|---|---|
| **Apple Developer Program** | **99 USD/año.** Inevitable. Sin esto no hay TestFlight ni App Store, punto. |
| Runner macOS de GitHub Actions | Minutos de Actions. Compilar para simulador (lo que ya hace `mobile-ios.yml` en cada PR) tarda unos minutos; firmar y subir, entre 15 y 25. |
| Certificados, perfiles, subida | 0 — OpenSSL y `altool`, ambos gratuitos. |
| Mac alquilada, Codemagic, fastlane, Expo | 0 — no se usa ninguno. |

**Total: 99 USD/año.** Ese es el suelo y no hay forma de bajarlo.

## Lo que YA funciona sin gastar un peso

`.github/workflows/mobile-ios.yml` genera el proyecto con XcodeGen y compila
contra el SDK del simulador con la firma desactivada, en cada empujón que toque
`apps/mobile-native/ios/**`. **Eso no necesita cuenta de Apple ni certificado.**

Es la regla que existe por lo que pasó en NEXARA: el árbol de Swift creció hasta
45.000 líneas sin que `xcodebuild` lo mirara una sola vez, porque el único flujo
que tocaba iOS era el de TestFlight y ese exige seis secretos de Apple que aún no
existían. Cuando por fin se compiló, el primer intento sacó cinco tipos
declarados dos veces, una llave sobrante que dejaba dos modificadores fuera de su
`struct`, y un objetivo de despliegue incompatible con APIs ya usadas en 27
ficheros. Aquí el compilador entra desde el primer PR.

---

## Fase 1 — Lo que solo puede hacer Adam (una vez)

Son los pasos que exigen una tarjeta o una decisión humana. Ningún guion los
puede hacer por ti.

### 1. Alta en el Apple Developer Program — 99 USD/año

<https://developer.apple.com/programs/enroll/>

Por la vía de organización, Apple primero verifica que el solicitante tiene
autoridad para firmar contratos por la entidad —correo, y a veces una llamada— y
**solo después** manda el enlace para completar el alta, que es donde se paga.
Hasta ese correo no hay nada que hacer en el portal, porque el portal aún no
existe para esa cuenta.

Cuando esté activa, apunta el **Team ID**: diez caracteres, esquina superior
derecha de <https://developer.apple.com/account>.

### 2. Clave de la API de App Store Connect

<https://appstoreconnect.apple.com/access/integrations/api>

- Genera una clave con rol **App Manager**.
- Descarga el `AuthKey_XXXXXXXXXX.p8`. **Solo se puede descargar una vez.**
- Guárdalo tal cual, sin renombrar, en `C:\dev\secrets\experiencebt-ios\`.
- Apunta el **Issuer ID**, el UUID que sale encima de la tabla.

Esta clave sustituye a "iniciar sesión en Xcode": con ella el runner registra el
identificador, activa las capacidades y descarga el perfil solo.

### 3. Certificado de distribución — desde Windows

Aquí es donde casi todo el mundo se rinde y compra un Mac mini. No hace falta:
Keychain Access no hace magia, genera una petición de firma con OpenSSL por
debajo. Se hace lo mismo desde PowerShell:

```powershell
# Petición de firma (CSR)
openssl req -new -newkey rsa:2048 -nodes `
  -keyout C:\dev\secrets\experiencebt-ios\ios_distribution.key `
  -out    C:\dev\secrets\experiencebt-ios\ios_distribution.csr `
  -subj "/emailAddress=TU_APPLE_ID@dominio.com/CN=ExperienceBT/C=MX"
```

Sube el `.csr` a
<https://developer.apple.com/account/resources/certificates/add>, eligiendo
**Apple Distribution** (no *Development*). Descarga el `.cer` y conviértelo:

```powershell
cd C:\dev\secrets\experiencebt-ios
openssl x509 -inform DER -in distribution.cer -out distribution.pem
openssl pkcs12 -export -legacy -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES `
  -inkey ios_distribution.key -in distribution.pem `
  -out ios_distribution.p12 -passout pass:UNA_CLAVE_LARGA_QUE_GUARDES
```

**El `.p12` va en 3DES/SHA1, no en el formato por omisión de OpenSSL 3.** Por
omisión cifra con AES-256 y `security import` de macOS ha fallado con eso. La
clave privada se queda en `C:\dev\secrets\experiencebt-ios` y no entra nunca al
repositorio.

### 4. Registrar el identificador y dar de alta la app

Van en este orden: el formulario de app nueva solo ofrece identificadores que ya
existan.

**a) El identificador** —
<https://developer.apple.com/account/resources/identifiers/add/bundleId>

- Tipo: **App IDs** → **App**
- Bundle ID: **Explicit**, `mx.experiencebt.mobile.ExperienceBTApp`
- Capacidades: **ninguna**. En concreto, **no marques Push Notifications**: la
  app no tiene código de notificaciones remotas (la de Android tampoco), y los
  dos ficheros de entitlements van vacíos a propósito. Marcar una capacidad que
  el binario no declara no rompe nada; declararla en el binario sin marcarla
  aquí sí — falla la firma con «Provisioning profile doesn't include
  aps-environment».

**b) La app** — <https://appstoreconnect.apple.com/apps> → **+** → Nueva app.

- Plataforma: iOS
- Identificador de paquete: el que acabas de crear
- SKU: `experiencebt-mobile`

### 5. Cargar los secretos en GitHub

Seis secretos de repositorio:

| Secreto | De dónde sale |
|---|---|
| `IOS_TEAM_ID` | Portal de desarrollador, esquina superior derecha |
| `IOS_DIST_CERT_P12_BASE64` | `[convert]::ToBase64String([IO.File]::ReadAllBytes("ios_distribution.p12"))` |
| `IOS_DIST_CERT_PASSWORD` | La clave que pusiste en `-passout` |
| `ASC_KEY_ID` | Los diez caracteres del nombre del `.p8` |
| `ASC_ISSUER_ID` | El UUID de la tabla de claves |
| `ASC_KEY_P8_BASE64` | Base64 del `AuthKey_*.p8` |

---

## Fase 2 — Construir y subir

Falta el flujo de TestFlight (`ios-testflight.yml`); hoy solo existe el de
compilación. Cuando se escriba, conviene lanzarlo la primera vez sin subir:
compila y firma pero no gasta un número de construcción en App Store Connect, y
el `.ipa` queda como artefacto descargable.

El flujo debe validar contra App Store Connect **antes** de subir, así los
rechazos típicos (icono con canal alfa, permisos sin descripción, entitlements
que el perfil no cubre) salen en el registro y no consumen envío.

**El disparador tiene que ser `workflow_dispatch` a secas.** Un disparador
`pull_request` dejaría que cualquiera abriese un PR desde una bifurcación con un
paso que imprime el certificado de distribución.

## Fase 3 — TestFlight

App Store Connect → TestFlight → añadir la construcción → invitar por correo.
Las pruebas internas (hasta 100 personas del equipo) **no pasan por revisión de
Apple**: la construcción está instalable en cuanto termina el procesado, entre 5
y 30 minutos.

Para salir a App Store sí hay revisión, y hace falta ficha, capturas, aviso de
privacidad y el cuestionario de datos. En ese cuestionario, lo que la app
recoge de verdad: correo y contraseña para autenticar (ligados a la identidad),
y nada de rastreo ni de publicidad.

---

## Decisiones tomadas, para que nadie las deshaga sin saber

**Cero paquetes SPM.** Todo lo que la app usa viene del sistema: URLSession,
Security (llavero), Network (`NWPathMonitor`), LocalAuthentication y VisionKit.
Cada paquete son minutos de compilación por construcción y un punto más donde la
firma puede fallar. Si algún día hace falta uno, se declara en `project.yml`.

**`INFOPLIST_FILE` en vez del bloque `info:` de XcodeGen.** Con `info:`, XcodeGen
*regenera* `Resources/Info.plist` con las claves que se listen y borra el resto:
se llevaría por delante `NSCameraUsageDescription` y
`NSBluetoothAlwaysUsageDescription`, y Apple rechaza cualquier binario que use
esas API sin su descripción.

**Dos ficheros de entitlements, hoy vacíos.** APNs distingue entorno de
desarrollo y de producción, y un token de uno no vale en el otro; TestFlight y
App Store usan **siempre** `production`. Como todavía no hay push, los dos van
vacíos: el día que se cablee, `development` en Debug y `production` en Release,
y hay que activar la capacidad en el portal antes de firmar.

**El objetivo de despliegue es iOS 17.** El código usa
`onChange(of:) { old, new in }` de dos parámetros. Bajar a iOS 16 obliga a
reescribir todos esos puntos. iOS 17 cubre iPhone XS (2018) en adelante, de sobra
para tablets de taquilla y teléfonos de puerta.

**`UIUserInterfaceStyle = Dark`.** No es una preferencia estética: es la marca en
todas las superficies del producto, y la app se opera de noche en puertas de
recinto.

---

## Lo que sigue sin resolverse

**El icono.** `Resources/Assets.xcassets/AppIcon.appiconset` existe con su hueco
de 1024×1024 pero **sin imagen**: eso compila y deja el proyecto generable, pero
App Store Connect rechaza el envío. Antes del primer `.ipa` hay que dejar ahí un
PNG de 1024×1024, **sin canal alfa** y sin transparencia, y añadir su nombre al
`Contents.json` (`"filename": "AppIcon.png"`).

**No hay simulador en Windows.** Cada iteración visual es lanzar el flujo,
esperar e instalar por TestFlight en un iPhone real. Para publicar está bien;
para depurar un fallo visual, es doloroso. Ese es el coste real de no tener Mac,
no el de la subida.

**Las pantallas de las cuatro superficies están sin implementar.**
`UI/Modules/FeatureStubs.swift` las cubre con pantallas honestas que dicen qué
falta; el núcleo (sesión, cliente HTTP, catálogo, sistema de diseño, navegación)
sí está completo. Ese fichero se borra cuando lleguen las reales.

---

## Cuando algo falla

| Síntoma en el registro | Qué pasa |
|---|---|
| `scheme ExperienceBTApp not found` | XcodeGen no generó el esquema compartido. El bloque `schemes:` de `project.yml` es lo que lo garantiza; si alguien lo quita, vuelve. |
| `No signing certificate "iOS Distribution" found` | El `.p12` no entró en el llavero. Revisa que la contraseña del secreto sea la del `.p12` y no otra. |
| El paso de firma se cuelga hasta agotar el tiempo | Falta `security set-key-partition-list` tras importar el `.p12`. |
| `Provisioning profile doesn't include aps-environment` | Alguien puso `aps-environment` en los entitlements sin activar Push en el identificador. |
| `The bundle version must be higher than the previously uploaded version` | Se reusó un número de construcción; lánzalo con uno mayor. |
| `Invalid App Store Icon ... can't be transparent nor contain an alpha channel` | El PNG del icono lleva canal alfa. |
| `None of the input catalogs contained a matching app icon set` | Alguien borró `AppIcon.appiconset` o renombró `ASSETCATALOG_COMPILER_APPICON_NAME`. |
