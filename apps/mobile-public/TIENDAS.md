# App pública (boletos) → App Store y Google Play

Lista de pasos para publicar `mx.experiencebt.boletos` en las dos tiendas. Arriba está lo que ya quedó listo en el
repo; después, en orden, lo que **solo Adam puede hacer** (cuentas, consolas, llaves y datos legales).

---

## 0. Lo que ya está en el repo

| Pieza | Dónde | Qué hace |
|---|---|---|
| TestFlight | `.github/workflows/mobile-public-testflight.yml` | Solo manual. Genera el proyecto con XcodeGen, archiva en Release, firma automáticamente con la clave de ASC, **revisa que el binario no lleve código DEMO**, valida y sube. Usa los **mismos seis secretos** que la app de operación (`IOS_DIST_CERT_P12`, `IOS_DIST_CERT_PASSWORD`, `IOS_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY`). |
| AAB de Play (en CI) | `.github/workflows/mobile-public-play.yml` | Solo manual. Pruebas, `bundleExperiencebtRelease` firmado (flavor `experiencebt`), revisa que el dex no lleve DEMO y deja el AAB y `mapping.txt` como artefacto. **No sube a Play.** |
| AAB de Play (en la PC) | `scripts/mobile/build-play-aab-boletos.ps1` | Crea el keystore fuera del repo, compila el AAB firmado, revisa DEMO, guarda `mapping.txt` y, si quieres, carga los secretos de Android en GitHub. |
| Capturas de tienda | `.github/workflows/mobile-public-capturas-tienda.yml` | Solo manual. iPhone 6.9" (1320×2868) y Play 1080×1920 + tableta 1200×1920, con la barra de estado limpia (9:41). |
| Firma Android | `android/app/build.gradle.kts` | Toma la llave de `BOLETOS_KEYSTORE_*` (CI) o de `android/key.properties` (ignorado por Git). Sin llave, `bundleRelease` se detiene: nunca sale un release firmado en debug. `-PDEMO=1` también lo detiene. R8 y el recorte de recursos están activos. |
| Versión Android | `android/gradle.properties` | `VERSION_CODE` y `VERSION_NAME` (CI las cambia con `-P`). |
| iOS Release | `ios/project.yml` | Release no define `DEBUG`, así que `-demo`, `-pantalla` y `-sinRed` no se compilan. dSYM activado. Bundle `mx.experiencebt.boletos`, nombre en pantalla «ExperienceBT». |
| Manifiesto de privacidad | `ios/Resources/PrivacyInfo.xcprivacy` | Sin rastreo. Datos: nombre, correo e historial de compras, ligados a la persona y usados solo para que la app funcione. API con motivo obligatorio: `UserDefaults` (CA92.1). |
| Info.plist | `ios/Resources/Info.plist` | `ITSAppUsesNonExemptEncryption = false` (solo HTTPS del sistema y HMAC para el QR, ambos exentos), texto de permiso de calendario, sin excepciones de ATS. |
| Ícono iOS | `Assets.xcassets/AppIcon` | 1024×1024 RGB sin transparencia, como lo pide Apple. |

**Código DEMO:** la orden de muestra y las pantallas de capturas existen solo en depuración. En Android,
`BuildConfig.DEMO` vale `false` en release y R8 borra ese código. En iOS está dentro de `#if DEBUG`. Los dos flujos
fallan si encuentran restos en el binario final. Por eso **el revisor no puede ver un boleto de muestra**: ver §3.

---

## 1. Bloqueos antes de mandar a revisión

1. **Mercado Pago en producción, probado de punta a punta.** Hace falta una compra real desde la app (Android e
   iOS): pago, regreso a la app, orden COMPLETED, QR en «Mis boletos» y correo con «Ver mis boletos». Sin esto,
   Apple rechaza por 2.1 («la compra no funciona»).
2. **Contacto oficial de soporte.** Faltan WhatsApp, correo y horario en `data/Contacto.kt` y `Data/Contacto.swift`,
   que hoy están en `null`. Las dos tiendas exigen un **correo de contacto** en la ficha. Mientras no esté, solo se ve
   «Centro de ayuda».
3. **Aviso de privacidad completo** en `https://feriapuebla.experiencebt.com.mx/privacidad`
   (`apps/web/app/privacidad/page.tsx`). Hoy es genérico. Le falta:
   - quién es el responsable (razón social y domicilio, como pide la LFPDPPP);
   - que la app guarda los boletos solo en el teléfono;
   - que no hay rastreo, publicidad ni analítica;
   - cuánto tiempo se guardan los datos;
   - un correo para ejercer los derechos ARCO y pedir el borrado.

   Apple lo revisa (5.1.1) y Play lo enlaza desde la ficha. Las páginas `/privacidad`, `/terminos` y `/ayuda` existen
   en el código de `apps/web`. Desde este entorno no pude abrir el dominio para confirmar que respondan 200: hay que
   abrirlas antes de pegarlas en las consolas.
4. **Permiso para usar la marca «Feria de Puebla»** (nombre, logo y fotos). Apple puede pedir documentación por
   la guía 5.2.1. Ten a mano un oficio o contrato del organizador. Si no existe, la ficha no debe decir «oficial».
5. **Enlaces del correo que abren la app.** Hay que llenar `APP_ANDROID_SHA256` y `APP_APPLE_TEAM_ID` en el `.env` del
   servidor y redesplegar la web. Ver los pasos A7 y G6. Sin esto la app funciona, pero el enlace del correo abre el
   navegador.
6. **Ícono 3D del logo real aprobado por Adam y capataz 10/10.** Lo pide `README.md` de esta carpeta.

---

## 2. Apple: pasos que solo puede hacer Adam

- **A1. Secretos.** Si TestFlight ya funciona para la app de operación, los seis secretos ya existen y no hay que
  hacer nada. Si no, ejecuta `scripts/mobile/crear-certificado.ps1` y luego
  `scripts/mobile/subir-secretos.ps1 -Repo <owner/repo>`. La clave de ASC debe tener el rol **App Manager**.
- **A2. Registrar el identificador** (si no aparece en el menú de A3). En developer.apple.com, entra a
  Certificates, IDs & Profiles → Identifiers → **+** → App IDs, y llena:
  - Bundle ID explícito: `mx.experiencebt.boletos`
  - Descripción: «ExperienceBT Boletos»
  - Capacidad: **Associated Domains**

  Otra opción: lanzar el flujo de TestFlight con `subir = false`. `-allowProvisioningUpdates` registra el
  identificador.
- **A3. Crear la app en App Store Connect.** Entra a Apps → **+** → Nueva app y llena:
  - Plataforma: iOS
  - Nombre: **ExperienceBT Boletos**
  - Idioma principal: Español (México)
  - Bundle ID: `mx.experiencebt.boletos`
  - SKU: `experiencebt-boletos`
  - Acceso: completo

  El nombre no puede ser solo «ExperienceBT», porque la app de operación ya usa ese nombre en pantalla. Conviene que
  la de operación se llame en tienda «ExperienceBT Staff» o algo parecido.
- **A4. Primer build.** En Actions → «iOS · TestFlight · app pública (boletos)», pon `version = 1.0.0` y
  `subir = true`. O desde la terminal: `gh workflow run mobile-public-testflight.yml -f version=1.0.0 -f subir=true`.
  El número de build es 1000 + el número de ejecución, a menos que lo fijes tú. App Store Connect tarda de 5 a 30
  minutos en procesarlo. No pregunta por cifrado, porque `ITSAppUsesNonExemptEncryption = false`.
- **A5. TestFlight interno.** Agrega a Adam como probador interno. Esto no pasa por revisión. Prueba la compra real
  (§1.1), el enlace del correo, «Pegar enlace», el aviso de apertura y «Agregar al calendario».
- **A6. Privacidad de la app** (App Store Connect → Privacidad de la app). Debe coincidir con `PrivacyInfo.xcprivacy`:
  - ¿Recopilan datos? **Sí.**
  - **Información de contacto → Nombre**: sí. Uso: Funcionalidad de la app. Ligado a la identidad: **Sí**.
    Rastreo: **No**.
  - **Información de contacto → Correo electrónico**: igual que el nombre. Se usa para enviar el boleto y para
    «Recuperar mis boletos».
  - **Compras → Historial de compras**: sí. Uso: Funcionalidad de la app. Ligado: **Sí**. Rastreo: **No**.
  - **Información financiera → Pago**: **No** se declara. La tarjeta se captura en la página de Mercado Pago y la
    app nunca la ve.
  - Todo lo demás (ubicación, identificadores, uso, diagnóstico, contactos, fotos y demás): **No**.
  - Datos usados para rastrearte: **Ninguno**.
  - URL de la política de privacidad: `https://feriapuebla.experiencebt.com.mx/privacidad`.
- **A7. Team ID en el servidor.** Pon `APP_APPLE_TEAM_ID=<IOS_TEAM_ID>` en el `.env` de la web y redesplegala.
  Comprueba que `https://feriapuebla.experiencebt.com.mx/.well-known/apple-app-site-association` responda JSON con
  `<TEAM>.mx.experiencebt.boletos`.
- **A8. Clasificación por edad.** Contesta «Ninguno» o «No» en todo. No hay acceso libre a la web: Safari solo se abre
  en Mercado Pago y en las páginas propias. No hay apuestas ni concursos. El resultado esperado es **4+**.
- **A9. Datos de la ficha.**
  - Categoría principal: **Entretenimiento**. Secundaria: **Estilo de vida**.
  - Precio: Gratis.
  - Disponibilidad: México.
  - Copyright: «2027 <razón social>».
  - Textos: los de §4.
- **A10. Capturas.** Ejecuta «capturas de TIENDA» y sube `appstore-69-*.png` en el espacio de **iPhone de 6.9"**.
  App Store Connect escala esas capturas a los tamaños menores. La app es solo para iPhone, así que no lleva
  capturas de iPad. Ver §5.
- **A11. Información para la revisión.**
  - ¿Requiere inicio de sesión?: **No**.
  - Contacto: nombre, teléfono y correo de Adam.
  - Notas: el texto de §3, con el enlace del boleto de revisor.
- **A12. Enviar.** Elige el build en «Compilación», marca «Publicar manualmente esta versión» y envía a revisión.
  La guía 3.1.5(a) permite cobrar fuera de Apple porque los boletos se usan en un evento físico. Ya va explicado en
  las notas.

## 3. Cómo ve el revisor un boleto (sin DEMO en release)

La venta en línea abre el **15 de enero de 2027, 10:00**. Si la revisión llega antes, el revisor solo verá la cuenta
regresiva. Apple puede rechazar eso por 2.1 o 4.2 si no se explica. Esta es la salida segura, sin código especial en
la app:

1. Adam crea **una orden de cortesía real** desde taquilla o admin. La API ya permite cortesías al personal. Usa estos
   datos:
   - Nombre: «App Review»
   - Correo: uno que Adam controle
   - Boletos: 2 accesos generales, en el evento real de la feria
2. Copia el enlace de la orden: `https://feriapuebla.experiencebt.com.mx/orders/<id>?token=<token>`. Es el mismo que
   llega en el correo con «Ver mis boletos». Confirma en un teléfono que, al pegarlo, el boleto aparece con su QR.
3. Revisa en las dos apps (Android e iOS) que la etiqueta del botón siga siendo «Agregar» y «Pegar enlace». Si cambió,
   corrige las instrucciones de abajo. Luego pega ese enlace en las notas de revisión de Apple (abajo) y en «Acceso a la app» de Play (G5).
4. Cuando las dos apps estén aprobadas, **anula esa orden** desde admin. Así el QR deja de servir en la puerta.

Notas para Apple (en inglés; los revisores las leen así):

```
ExperienceBT Boletos is the ticketing app for Feria de Puebla 2027 (Puebla, Mexico, Apr 22 – May 9, 2027).
No account or login is needed: tickets are stored on the device.

Online sales open on January 15, 2027, 10:00 (America/Mexico_City). Before that date the Buy tab shows a
countdown and an "Notify me" option (local notification) and "Add to calendar".

To see a real ticket without buying, please use this reviewer order (created for App Review, no payment needed):
  1. Open the "Mis boletos" (My tickets) tab.
  2. Tap "Agregar" (Add), then "Pegar enlace" (Paste link).
  3. Paste this link:  https://feriapuebla.experiencebt.com.mx/orders/<ID>?token=<TOKEN>
  The ticket appears with a dynamic QR code that refreshes every 15 seconds and also works offline.
Opening the same link from Mail or Notes also opens the app directly (Universal Link).

Payments: tickets are for a physical event, so payment is processed by Mercado Pago in SFSafariViewController
(guideline 3.1.5(a)). The app never sees card data.
Calendar: the app uses EKEventEditViewController (no calendar read access).
Contact: <Adam's name>, <phone>, <email>.
```

## 4. Textos de la ficha (español de México)

| Campo | Texto | Límite |
|---|---|---|
| Nombre (iOS y Play) | **ExperienceBT Boletos** | 20 / 30 |
| Subtítulo (iOS) | **Boletos de la Feria de Puebla** | 29 / 30 |
| Descripción corta (Play) | **Compra tus boletos de la Feria de Puebla 2027 y lleva tu QR, aun sin señal.** | 75 / 80 |
| Palabras clave (iOS) | `entradas,tickets,qr,palenque,teatro del pueblo,conciertos,eventos,cartelera,expositor,juegos,2027` | 97 / 100 |
| Texto promocional (iOS) | La venta de boletos de la Feria de Puebla 2027 abre el 15 de enero. Activa el aviso y compra en cuanto abra: tu QR queda en el teléfono y funciona sin señal. | 157 / 170 |
| URL de soporte | `https://feriapuebla.experiencebt.com.mx/ayuda` | |
| URL de marketing (iOS) | `https://feriapuebla.experiencebt.com.mx` | |
| Política de privacidad | `https://feriapuebla.experiencebt.com.mx/privacidad` | |

Las palabras clave no repiten «feria», «puebla» ni «boletos». Apple ya las toma del nombre y del subtítulo.

**Descripción completa** (iOS y Play):

```
Tus boletos de la Feria de Puebla 2027, en tu teléfono.

Compra en minutos, sin crear cuenta, y entra con un QR que funciona aunque no tengas señal.

• COMPRA SEGURA. Eliges tus accesos, ves el total con cargos antes de pagar y pagas con Mercado Pago: tarjeta,
  efectivo en tiendas o saldo. Nunca vemos ni guardamos tu tarjeta.
• FILA VIRTUAL. Si hay mucha demanda, te formamos y te avisamos cuándo es tu turno. Sin recargar la página.
• TU QR, SIEMPRE A LA MANO. Tus boletos se guardan en el teléfono. El código cambia cada pocos segundos para que
  nadie lo pueda copiar, y sirve sin internet en la entrada. Al abrirlo, la pantalla sube el brillo sola.
• SIN CUENTA. ¿Cambiaste de teléfono? Recupera tus boletos con el correo de tu compra o pegando el enlace que te
  enviamos.
• QUE NO SE TE PASE. Activa el aviso y te recordamos cuando abra la venta, o agrégalo a tu calendario.
• TODO SOBRE LA FERIA. Fechas, qué vivir, cómo llegar al Centro Expositor y preguntas frecuentes.
• Modo claro u oscuro y texto grande compatible con la accesibilidad de tu teléfono.

La Feria de Puebla 2027 se celebra del 22 de abril al 9 de mayo de 2027.
¿Dudas? feriapuebla.experiencebt.com.mx/ayuda
```

Antes de publicar:

- Si tienes permiso del organizador (§1.4), puedes añadir «App oficial de boletos» en la primera línea.
- Revisa que los métodos de pago («efectivo en tiendas», «saldo») sean los que de verdad estén activos en la cuenta
  de Mercado Pago. Si no lo están, déjalo en «paga con Mercado Pago».

## 5. Capturas y gráficos

| Tienda | Requisito | De dónde sale |
|---|---|---|
| App Store, iPhone 6.9" (obligatorio) | 1320×2868, PNG o JPG, de 3 a 10 | Flujo `mobile-public-capturas-tienda.yml`, archivos `appstore-69-01…08`. Las de `boletos-ios-capturas-*` (iPhone 16 Pro, 1206×2622) **no** cubren este tamaño. |
| Play, teléfono (obligatorio, mínimo 2) | Proporción 9:16, entre 320 y 3840 px por lado | Mismo flujo, archivos `play-telefono-01…08` (1080×1920). Las del capataz (Pixel 6, 1080×2400) se pasan del límite de 2:1 que acepta Play. |
| Play, tableta de 7" y 10" (opcional) | Mismas reglas | Archivos `play-tableta-*` (1200×1920). |
| Play, ícono | 512×512 PNG de 32 bits | Reducir `ios/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png` (ya sin alfa). |
| Play, gráfico de funciones | 1024×500 JPG o PNG, sin alfa | **Falta diseñarlo.** Logo de la feria y «ExperienceBT Boletos» sobre el rosa de la marca. |

Orden sugerido:

1. Inicio (cuenta regresiva)
2. Comprar con desglose
3. Boleto con QR
4. Mis boletos
5. Fila virtual
6. Detalle de la compra
7. Info
8. Inicio en oscuro

Las capturas usan la orden de muestra de depuración. En las tiendas está permitido mostrar datos de ejemplo.

## 6. Google Play: pasos que solo puede hacer Adam

- **G1. Llave de subida** (una sola vez, en la PC):
  ```
  pwsh -File scripts\mobile\build-play-aab-boletos.ps1 -CreateKeystore
  ```
  - Crea `C:\dev\secrets\experiencebt\boletos-upload.jks` y `boletos-upload.properties`, fuera del repo.
  - **Respalda los dos fuera de la PC.**
  - Para compilar en GitHub en lugar de la PC, añade una vez `-SubirSecretos -Repo <owner/repo>`. Eso carga los
    secretos `ANDROID_BOLETOS_KEYSTORE_B64`, `ANDROID_BOLETOS_KEYSTORE_PASSWORD`, `ANDROID_BOLETOS_KEY_ALIAS` y
    `ANDROID_BOLETOS_KEY_PASSWORD`.
- **G2. Primer AAB** (`versionCode` 1, `versionName` 1.0.0). Hay dos formas:
  - En la PC: `pwsh -File scripts\mobile\build-play-aab-boletos.ps1`.
  - En GitHub: `gh workflow run mobile-public-play.yml -f version_name=1.0.0 -f version_code=1` y luego descargar el
    artefacto `boletos-play-1.0.0-1`.

  Para las siguientes versiones usa `-BumpVersionCode` o un `version_code` mayor. Play nunca acepta un número repetido.
- **G3. Crear la app en Play Console.** Entra a Todas las apps → Crear app y llena:
  - Nombre: **ExperienceBT Boletos**
  - Idioma predeterminado: Español (Latinoamérica), es-419
  - Tipo: App
  - Precio: Gratis

  Acepta las declaraciones.

  **Ojo:** si la cuenta de desarrollador es **personal** y se creó después de noviembre de 2023, Play exige una
  **prueba cerrada con al menos 12 testers durante 14 días** antes de pasar a producción. Las cuentas de
  organización no tienen esa regla. Revisa el tipo de cuenta en Configuración → Detalles del desarrollador.
- **G4. Prueba interna y firma de apps.** Entra a Pruebas → Prueba interna → Crear versión:
  - Acepta **Play App Signing** con la llave generada por Google, que es la opción por omisión.
  - Sube el `.aab` **a mano**. La primera subida de una app nueva no se puede hacer por API.
  - Agrega a Adam como tester y prueba desde el enlace de Play, no desde el APK de depuración. Es el único
    momento en que se prueban R8 y la firma real.
- **G5. Contenido de la app** (Política → Contenido de la app):
  - Política de privacidad: `https://feriapuebla.experiencebt.com.mx/privacidad`.
  - Anuncios: **No**.
  - Acceso a la app: **«Algunas funciones están restringidas»**. Instrucciones: «Abre Mis boletos → Agregar → Pegar
    el enlace y pega:» seguido del enlace de revisor de §3. Agrega una nota: «La venta en
    línea abre el 15 de enero de 2027».
  - Clasificación de contenido (IARC):
    - Correo: el de soporte.
    - Categoría: «Todas las demás apps».
    - Responde **No** a todo: violencia, sexo, lenguaje, sustancias, apuestas, interacción entre usuarios, compartir
      ubicación y compras digitales. Los boletos son un bien físico que se paga fuera de Google Play.
    - Resultado esperado: «Para todos» o 3+.
  - Público objetivo: **18 años o más**. Así no entra en la política de Familias. Compra con pago, nada pensado para
    niños.
  - App de noticias: No. App de COVID: No. App gubernamental: No. Funciones financieras: «Mi app no ofrece funciones
    financieras». Salud: No.
  - ID de publicidad: **No** lo usa. No hay SDK de anuncios ni de analítica, y el manifiesto no pide `AD_ID`.
  - **Seguridad de los datos**:
    - ¿Recopila o comparte datos? **Sí**.
    - ¿Datos cifrados en tránsito? **Sí** (solo HTTPS).
    - ¿Ofreces una forma de pedir que se borren los datos? Contesta **Sí** solo cuando exista el correo oficial de
      §1.2 y el aviso de privacidad diga cómo pedirlo. Mientras tanto contesta **No**. No hay cuentas, así que no
      aplica el requisito de borrar la cuenta.
    - **Información personal → Nombre**: recopilado, **no compartido**, no se procesa solo de forma efímera,
      **obligatorio**. Finalidad: Funcionalidad de la app.
    - **Información personal → Dirección de correo electrónico**: igual. Finalidades: Funcionalidad de la app.
      También cuenta como «Comunicaciones del desarrollador» porque se envía el correo con el boleto. Marca las dos.
    - **Información financiera → Historial de compras**: recopilado, no compartido, obligatorio. Finalidad:
      Funcionalidad de la app.
    - **Información financiera → Información de pago**: **No**. Mercado Pago la captura en su propia pestaña.
      Enviarle datos a quien procesa el pago por tu cuenta no cuenta como «compartir».
    - Ubicación, contactos, fotos, actividad en la app, navegación, registros de fallos, diagnóstico, IDs del
      dispositivo: **No**.
    - Los boletos que se guardan solo en el teléfono y las notificaciones locales no salen del dispositivo, así que no
      se declaran.
- **G6. Huella para los enlaces del correo.** En Integridad de la app → Firma de apps, copia la **SHA-256 del
  certificado de la llave de firma de apps**. Ponla en el `.env` del servidor:
  `APP_ANDROID_SHA256=<firma de apps>,<llave de subida>`. La huella de la llave de subida aparece en el resumen del
  flujo y en la salida del script. Redespliega la web y comprueba que
  `https://feriapuebla.experiencebt.com.mx/.well-known/assetlinks.json` responda con `mx.experiencebt.boletos`.
- **G7. Ficha de Play Store.** Usa los textos de §4 y las imágenes de §5. Llena también:
  - Categoría: **Eventos**.
  - Etiquetas: Boletos, Eventos.
  - Correo de contacto: el oficial de §1.2.
  - Sitio web: la URL de marketing.
- **G8. Países:** México.
- **G9. Lanzamiento.** Pasa de prueba interna a prueba cerrada si la cuenta es personal (G3), y de ahí a producción
  con **lanzamiento por etapas** (20 % y luego 100 %). La primera revisión de una app nueva tarda de 1 a 7 días.

## 7. Versiones

- La misma `version` en las dos tiendas: 1.0.0 para el lanzamiento.
- iOS: el build lo pone el flujo (1000 + número de ejecución) y tiene que subir en cada envío.
- Android: `VERSION_CODE` en `android/gradle.properties`. Haz commit después de cada subida para que el número no
  se repita.
- Los flujos de tienda son **solo manuales** (`workflow_dispatch`). No les agregues `push` ni `pull_request`: el
  material de firma estaría al alcance de cualquier PR.
