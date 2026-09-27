# ExperienceBT iOS (nativa)

App **100% nativa** en SwiftUI, sin una sola dependencia externa, en paridad con
`apps/mobile-native/android`. La app de Android es la fuente de verdad del
contrato: mismos nombres de campo JSON, mismas rutas, mismos permisos, mismos
hex de marca y mismos nombres de componentes.

## Estructura

```
ios/
├── project.yml                      # Definición XcodeGen (la única del proyecto)
├── ExperienceBTApp/
│   ├── App/                         # @main, ruta viva y raíz
│   ├── Session/                     # SessionStore (llavero + bootstrap en disco)
│   ├── Data/                        # Modelos Codable, ApiClient, servicios, repositorio
│   ├── Access/                      # Surface / Landing / SurfaceResolver
│   ├── Catalog/                     # ModuleCatalog (espejo del de Android)
│   ├── Navigation/                  # experiencebt:// (parseo y cola)
│   ├── Offline/                     # Red, cola de operaciones y estado de sync
│   ├── Security/                    # Bloqueo biométrico
│   ├── Util/                        # Fechas, dinero y estados en es-MX
│   └── UI/
│       ├── Enterprise/              # Tema y sistema de diseño Ebt*
│       ├── Common/                  # Lista genérica, barra offline, escáner
│       ├── Login/  Hub/             # Las dos pantallas del núcleo
│       └── Modules/                 # ModuleRouter + FeatureStubs (temporal)
└── Resources/
    ├── Info.plist
    ├── Assets.xcassets/             # AppIcon (pendiente de arte), AccentColor
    └── ExperienceBTApp.{Debug,Release}.entitlements
```

## Cómo se compila

`ExperienceBTApp.xcodeproj` **no se versiona**: son miles de líneas con
identificadores generados que nadie revisa en un diff y que provocan conflictos
en cada rama. `project.yml` es la única definición y el proyecto lo genera
XcodeGen dentro del runner de macOS.

En CI ya pasa solo, en cada empujón que toque `apps/mobile-native/ios/**`
(`.github/workflows/mobile-ios.yml`): genera el proyecto y compila contra el SDK
del simulador con la firma desactivada, así que **no hace falta cuenta de Apple
para que el código Swift esté comprobado**.

A mano, si algún día hay una Mac delante:

```bash
brew install xcodegen && xcodegen generate && open ExperienceBTApp.xcodeproj
```

## Contra qué API habla

`https://admin.experiencebt.com.mx/api/v1/`. La API no tiene host propio:
Traefik la enruta por `PathPrefix(/api)` dentro de cada dominio del producto y
Nest añade el prefijo global `api/v1`. Si algún día se levanta un host dedicado,
se cambia en `Data/ApiUrls.swift` y nada más.

Para apuntar el simulador a un backend local, añade la variable de entorno
`EBT_API_BASE_URL` al esquema de Xcode (Product → Scheme → Edit Scheme → Run →
Arguments), por ejemplo `http://localhost:4000/api/v1/`. Solo tiene efecto en
Debug; Release siempre va a producción.

## Lo que hay que saber antes de tocarlo

**La cabecera `X-Client-Platform: ios` no es decorativa.** Sin ella la API no
devuelve `refreshToken` ni `expiresIn` en el login, y la sesión muere a los
quince minutos sin poder renovarse.

**La renovación del token está serializada en un actor** (`TokenRefresher`). La
API detecta el reuso del refresh token y, cuando lo ve, revoca **todas** las
sesiones del usuario. Si diez peticiones caducan a la vez y cada una dispara su
renovación, el cajero se queda fuera en mitad de una fila. No llames a
`ApiClient.refreshSession` desde ningún otro sitio.

**El 401 se reintenta UNA vez.** Si el segundo intento también da 401, se emite
`SessionEvents.expired` y la raíz manda al login.

**Los modelos decodifican con valores por omisión.** Un campo nuevo del servidor
o un `null` inesperado no puede dejar la pantalla en blanco: mira
`Data/DecodingHelpers.swift`. Lo único que lanza es lo que sin ello no tendría
sentido (un `accessToken` ausente, un `id` ausente).

**El tema es oscuro y fijo.** La plist declara `UIUserInterfaceStyle = Dark`.
Ninguna pantalla declara colores propios: todos salen de `EbtColors`.

**Toda pantalla tiene que resolver cinco estados**: cargando, vacío, error con
reintento, 403 sin permiso y sin conexión. Los componentes ya existen
(`EbtLoading`, `EbtEmpty`, `EbtError`, `EbtForbidden`, `EbtOffline`) y
`SimpleListView` los encadena en el orden correcto — sin permiso manda sobre
error, y sin conexión sobre vacío, porque enseñar «no hay registros» cuando lo
que pasa es que no hay red es mentirle al operador.

## Paridad con Android

Toda vista, ruta y flujo existe también en `android/`. Si añades un módulo aquí,
añade su análogo allá (y viceversa). Cuando cambies el catálogo
(`Catalog/ModuleCatalog.swift`), comprueba que `UI/Modules/ModuleRouter.swift`
resuelve la clave nueva: un módulo en el menú sin ruta es un botón que no lleva
a ningún sitio.

## Distribución

La app iOS **no se sirve desde el VPS**: va por TestFlight y App Store Connect, y
se construye **sin Mac**. El runbook completo está en
[`PUBLICAR-SIN-MAC.md`](PUBLICAR-SIN-MAC.md).
