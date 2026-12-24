# App pública de ExperienceBT (comprador)

App nativa para el público: ver el evento, comprar boletos y llevar el QR en el teléfono. Es **otra app** que la de
operación (`apps/mobile-native`, taquilla y acceso): distinto público, distinta tienda, distinto ícono.

| | Android | iOS |
|---|---|---|
| Carpeta | `android/` (Kotlin + Jetpack Compose, Material 3) | `ios/` (SwiftUI, iOS 17, XcodeGen) |
| Id | `mx.experiencebt.boletos` (debug: `.debug`) | `mx.experiencebt.boletos` |
| Pago | Mercado Pago en Custom Tab | Mercado Pago en SFSafariViewController |
| QR sin señal | zxing core | CoreImage |

- Evento único hoy: Feria de Puebla 2027 (`data/Catalogo.kt`, `Data/Catalogo.swift`). La regla de negocio vive en la
  API de `https://feriapuebla.experiencebt.com.mx/api/v1`: discovery del evento, `/payments/config`, apartado, orden,
  estado y códigos. La app no recalcula precios ni la apertura de venta.
- Pantallas: Inicio (cuenta regresiva, qué vivir, en la feria), Comprar (boleto, total fijo, hoja de datos), Mis
  boletos (cartera local sin cuenta, QR a pantalla completa con brillo al máximo), Info (cómo llegar, FAQ, apariencia).
- Claro por omisión; oscuro o sistema desde Info. Tipografía Inter Tight (titulares), Inter (texto) y JetBrains Mono (datos), OFL; neutros con un solo acento rosa mexicano de la Feria, cromo solo en el pase y la marca, nunca dorado. Boleto con QR dinámico (`/orders/:id/passes`, cambia cada 15 s, sirve sin señal). Canon: `.ai/drafts/app-publica-ronda-6.md`.
- Enlaces: `https://feriapuebla.experiencebt.com.mx/orders/<id>?token=…` y `experiencebt://orden?...` agregan la
  orden a Mis boletos.

## Compilar

- Android: `./gradlew testExperiencebtDebugUnitTest assembleExperiencebtDebug` (JDK 17+; flavors `experiencebt` = la app de Play, con los eventos de todos los clientes, y `feria` = marca blanca de la Feria). `-PDEMO=1` siembra una orden de muestra para capturas; `-e cliente cartelera|marca` abre los clientes de muestra.
- iOS: solo en macOS o en CI (`.github/workflows/mobile-public-ios.yml`): `xcodegen generate` y `xcodebuild` sin firmar.
  En DEBUG, el argumento `-demo` siembra la orden de muestra.

## Antes de tiendas

Capataz 10/10, ícono 3D del logo real aprobado por Adam, token de Mercado Pago para probar la compra de punta a punta,
llenar `APP_ANDROID_SHA256` y `APP_APPLE_TEAM_ID` en el `.env` del servidor (la web ya sirve `assetlinks.json` y `apple-app-site-association`; ver `apps/web/lib/app-links.ts`), capturas de tienda desde esta versión, y publicar
solo desde GitHub Actions.

Paso a paso para App Store y Google Play (flujos, llaves, respuestas de privacidad, textos de ficha y notas para el
revisor): [`TIENDAS.md`](TIENDAS.md).
